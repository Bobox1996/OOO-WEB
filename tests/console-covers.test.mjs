import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import sharp from 'sharp'

const script = fileURLToPath(new URL('../scripts/prepare-console-covers.mjs', import.meta.url))

test('console build prepares only current public covers, tolerates failures and reuses unchanged previews', async t => {
  const cwd = await mkdtemp(join(tmpdir(), 'ooo-cover-test-'))
  const image = await sharp({ create: { width: 1200, height: 1600, channels: 3, background: 'red' } }).jpeg().toBuffer()
  const requests = []
  const project = { id: 'one', title: 'One', cover_image_id: 'b', images: [] }
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost')
    if (url.pathname === '/rest/v1/projects' && url.searchParams.get('hidden') === 'eq.false') {
      res.setHeader('Content-Type', 'application/json')
      return res.end(JSON.stringify([project, { id: 'two', title: 'Two', images: [] }]))
    }
    requests.push(url.pathname)
    if (url.pathname.endsWith('/missing.jpg')) res.writeHead(404).end()
    else res.end(image)
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(async () => {
    server.close()
    await rm(cwd, { recursive: true, force: true, maxRetries: 3 })
  })
  const origin = 'http://127.0.0.1:' + server.address().port
  const bucket = origin + '/storage/v1/object/public/drawings/'
  project.images = [
    { id: 'a', url: bucket + 'a.jpg', sort_order: 0 },
    { id: 'b', url: bucket + 'b.jpg', sort_order: 1 },
  ]
  async function build() {
    await promisify(execFile)(process.execPath, [script], {
      cwd, env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: origin, NEXT_PUBLIC_SUPABASE_ANON_KEY: 'test' },
    })
    return JSON.parse(await readFile(join(cwd, 'build/console-covers.json'), 'utf8'))
  }
  const first = await build()
  assert.deepEqual(Object.keys(first), [bucket + 'b.jpg'])
  const cover = first[bucket + 'b.jpg']
  assert.match(cover.placeholder, /^data:image\/webp;base64,/)
  const { format, width, height } = await sharp(await readFile(join(cwd, 'public', cover.src))).metadata()
  assert.deepEqual([format, width, height], ['webp', 1080, 864])
  assert.deepEqual(await build(), first)
  assert.deepEqual(requests, ['/storage/v1/object/public/drawings/b.jpg'])

  project.cover_image_id = null
  const replacement = await build()
  assert.deepEqual(Object.keys(replacement), [bucket + 'a.jpg'])
  assert.notEqual(replacement[bucket + 'a.jpg'].src, cover.src)
  project.images[0].url = bucket + 'missing.jpg'
  assert.deepEqual(await build(), {})
})
