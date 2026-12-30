import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import test from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { combineProducts, defaults, samples, writeProduct } from '../src/app/(admin)/admin/app/experiments/ooo-viewer/library.ts'

// The app uses Next's extensionless TypeScript imports. Resolve this module only
// for Node's native TypeScript runner.
const viewer = new URL('../src/app/(admin)/admin/app/experiments/ooo-viewer/', import.meta.url)
const hook = registerHooks({
  resolve(path, context, next) {
    if (path === './library' && context.parentURL === new URL('cloud.ts', viewer).href) {
      return next('./library.ts', context)
    }
    return next(path, context)
  },
})
const { canEdit, cloudSave, cloudFile, cloudDelete, cloudList, viewerLibrary } = await import(new URL('cloud.ts', viewer))
hook.deregister()

const owner = crypto.randomUUID()
const file = new Blob(['unchanged model bytes'], { type: 'application/unknown' })
const local = {
  id: crypto.randomUUID(), name: 'Sample', filename: 'Sample.glb', bytes: file.size,
  thumb: 'data:image/webp;base64,AAAA', settings: defaults, savedAt: Date.now(),
  view: { position: [1, 2, 3], target: [0, 0, 0], fit: 7 },
}
const path = owner + '/' + local.id + '.glb'
const response = (body, status = 200) => Response.json(body, { status })

function fixture() {
  const requests = []
  let row, bytes
  const client = createClient('https://fixture.invalid', 'local-test', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { async fetch(url, init) {
      const { pathname, searchParams } = new URL(url)
      requests.push([init.method, pathname])
      if (pathname === '/rest/v1/viewer_studio') return response({ user_id: owner })
      if (pathname === '/rest/v1/rpc/viewer_can_sync') return response(!stub.blocked)
      if (pathname === '/storage/v1/object/ooo-viewer/' + path) {
        if (init.method === 'GET') return new Response(bytes)
        const blob = init.body.get('')
        if (stub.rejectUpload) return response({ message: 'File too large' }, 413)
        bytes = blob
        return response({ Key: path })
      }
      if (pathname === '/storage/v1/object/ooo-viewer' && init.method === 'DELETE') {
        assert.deepEqual(JSON.parse(init.body).prefixes, [path])
        bytes = null
        return response([{ name: path }])
      }
      assert.equal(pathname, '/rest/v1/viewer_products')
      if (init.method === 'GET') {
        if (stub.personal && searchParams.get('user_id') === 'eq.' + stub.personal.user_id) return response([stub.personal])
        assert.equal(searchParams.get('user_id'), 'eq.' + owner)
        return response(row ? [row] : [])
      }
      if (init.method !== 'POST') {
        assert.equal(searchParams.get('user_id'), 'eq.' + owner)
        assert.equal(searchParams.get('id'), 'eq.' + row.id)
        if (searchParams.get('revision') !== 'eq.' + row.revision) {
          return response({ code: 'PGRST116', message: 'Revision mismatch' }, 406)
        }
      }
      if (init.method === 'DELETE') {
        const removed = row
        row = undefined
        return response(removed)
      }
      row = JSON.parse(init.body)
      return response(row)
    } },
  })
  const stub = { client, requests, get blob() { return bytes } }
  return stub
}

test('legacy copies are retained but not duplicated or re-imported', () => {
  const remote = { ...local, cloud: { userId: owner, revision: crypto.randomUUID() } }
  const other = { ...local, id: crypto.randomUUID() }
  const { pending, products } = combineProducts([local, other], [remote])
  assert.deepEqual(pending, [other])
  assert.equal(products.length, samples.length + 2)
  assert.equal(products.find(p => p.id === local.id), remote)
  assert.equal(combineProducts([local], []).products[0], local)
  assert.throws(() => writeProduct(remote, file), /guest library/)
})

test('private model and camera round-trip, metadata-only updates and stale edit rejection', async () => {
  const mock = fixture()
  const first = await cloudSave(mock.client, owner, local, file)
  assert.equal(mock.blob.type, 'model/gltf-binary')
  const items = await cloudList(mock.client, owner)
  assert.deepEqual(items, [first])
  assert.equal(mock.requests.filter(([, route]) => route.startsWith('/storage')).length, 1)
  assert.equal(await (await cloudFile(mock.client, items[0])).text(), await file.text())
  const changed = { ...first, settings: { ...defaults, exposure: 1.5 } }
  const second = await cloudSave(mock.client, owner, changed, file)
  await assert.rejects(cloudSave(mock.client, owner, first, file), /another device/)
  await assert.rejects(cloudDelete(mock.client, first, owner), /another device/)
  await assert.rejects(cloudSave(mock.client, crypto.randomUUID(), first, file), /account changed/)
  assert.equal((await cloudList(mock.client, owner))[0].settings.exposure, 1.5)
  assert.equal(mock.requests.filter(([method, route]) => method === 'POST' && route.startsWith('/storage')).length, 1)
  await cloudDelete(mock.client, second, owner)
  assert.deepEqual(await cloudList(mock.client, owner), [])
  assert.equal(mock.blob, null)
})

test('guests browse the studio without auth, fetch a GLB only on demand and cannot modify it', async () => {
  const mock = fixture()
  const published = await cloudSave(mock.client, owner, local, file)
  mock.requests.length = 0
  const library = await viewerLibrary(mock.client)
  assert.deepEqual(library, { entries: [published], studioId: owner, issue: '' })
  assert.deepEqual(mock.requests, [['GET', '/rest/v1/viewer_studio'], ['GET', '/rest/v1/viewer_products']])
  const [item] = library.entries
  assert.equal(canEdit(item), false)
  assert.equal(canEdit(item, owner), true)
  assert.equal(canEdit(local), true)
  await assert.rejects(cloudDelete(mock.client, item), /owner/)
  await assert.rejects(cloudDelete(mock.client, item, crypto.randomUUID()), /owner/)
  await assert.rejects(cloudSave(mock.client, crypto.randomUUID(), item, file), /account changed/)
  assert.equal(mock.requests.length, 2)
  assert.equal(await (await cloudFile(mock.client, item)).text(), await file.text())
  await assert.rejects(cloudFile(mock.client, { ...item, bytes: item.bytes + 1 }), /unavailable/)
  assert.deepEqual((await viewerLibrary(mock.client, owner)).entries, [published])
})

test('members also see public models, sign-out clears private entries and blocked accounts still browse', async () => {
  const mock = fixture()
  const published = await cloudSave(mock.client, owner, local, file)
  const member = crypto.randomUUID()
  mock.personal = { ...local, user_id: member, id: crypto.randomUUID(), revision: crypto.randomUUID(),
    saved_at: new Date().toISOString() }
  const { entries } = await viewerLibrary(mock.client, member)
  assert.deepEqual(entries.map(p => p.cloud.userId), [member, owner])
  assert.deepEqual((await viewerLibrary(mock.client)).entries, [published])
  mock.blocked = true
  const blocked = await viewerLibrary(mock.client, member)
  assert.deepEqual(blocked.entries, [published])
  assert.match(blocked.issue, /active OOO/)
})

test('failed file uploads and unsafe preview data cannot create cloud entries', async () => {
  const mock = fixture()
  mock.rejectUpload = true
  await assert.rejects(cloudSave(mock.client, owner, { ...local, id: '../unsafe' }, file), /Invalid/)
  await assert.rejects(cloudSave(mock.client, owner, { ...local, thumb: 'https://example.invalid' }, file), /Invalid/)
  await assert.rejects(cloudSave(mock.client, owner, local, file), /limit|failed/)
  assert.equal(mock.requests.length, 1)
  assert.deepEqual(await cloudList(mock.client, owner), [])
})

test('cloud sample views only need metadata, never copies of bundled models', async () => {
  const mock = fixture()
  const item = { ...local, ...samples[0], thumb: local.thumb }
  const result = await cloudSave(mock.client, owner, item, new Blob([new Uint8Array(item.bytes)]))
  assert.equal(result.sample, true)
  assert.equal(mock.blob, undefined)
  assert.equal(mock.requests.length, 1)
})

test('migration keeps files private even if older storage rules allow broad reads', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261230000100_viewer_products.sql', import.meta.url), 'utf8')
  assert.match(sql, /'ooo-viewer', 'ooo-viewer', false/)
  assert.match(sql, /viewer_products enable row level security/)
  assert.match(sql, /viewer_guard on storage.objects as restrictive/)
  assert.match(sql, /a\.stopped is not true/)
  assert.match(sql, /with check \(user_id = \(select auth\.uid\(\)\) and \(select public\.viewer_can_sync\(\)\)\)/)
})
