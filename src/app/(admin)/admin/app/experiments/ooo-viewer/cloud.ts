import type { SupabaseClient } from '@supabase/supabase-js'
import { backgrounds, presets, samples, type Product, type Settings, type View } from './library'

const bucket = 'ooo-viewer'
const table = 'viewer_products'
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/
const conflict = 'Changed on another device. Refresh the library and reopen the model.'
export class SyncError extends Error {}

type Row = {
  user_id: string, id: string, filename: string, bytes: number, thumb: string,
  settings: Settings, view: View, saved_at: string, revision: string
}

function vector(value: unknown) {
  return Array.isArray(value) && value.length === 3 && value.every(Number.isFinite)
}

function product(row: Row, owner: string): Product {
  const { id, filename, bytes, thumb, settings, view, saved_at, revision } = row
  const sample = samples.find(item => item.id === id)
  if (row.user_id !== owner || !uuid.test(revision) || (!sample && !uuid.test(id)) ||
      !/\.glb$/i.test(filename) || !Number.isSafeInteger(bytes) || bytes < 1 ||
      !/^data:image\/(webp|png|jpeg);base64,[a-zA-Z0-9+/]+=*$/.test(thumb) ||
      !presets.includes(settings?.light) || !Number.isFinite(settings.exposure) ||
      settings.exposure < .2 || settings.exposure > 2.2 ||
      !Number.isInteger(settings.background) || !backgrounds[settings.background] ||
      !vector(view?.position) || !vector(view.target) || !Number.isFinite(view.fit) ||
      view.fit <= 0 || !Number.isFinite(Date.parse(saved_at))) {
    throw new SyncError('Invalid cloud preview. Your local models are still available.')
  }
  // A cloud row may select a known sample, never a custom URL or storage path.
  return {
    ...(sample ?? { id, filename, bytes, name: filename.slice(0, -4) || 'Untitled' }),
    thumb, settings, view, savedAt: Date.parse(saved_at), cloud: { userId: owner, revision },
  }
}

function objectPath(owner: string, id: string) {
  if (!uuid.test(owner) || !uuid.test(id)) throw new SyncError('Invalid model identifier.')
  return owner + '/' + id + '.glb'
}

async function requireMember(client: SupabaseClient) {
  const { data: allowed, error } = await client.rpc('viewer_can_sync')
  if (error) throw new SyncError('Cannot connect to the cloud library. Try again later.')
  if (!allowed) throw new SyncError('An active OOO app or admin account is required.')
}

export async function cloudList(client: SupabaseClient, owner: string) {
  await requireMember(client)
  return listRows(client, owner)
}

async function listRows(client: SupabaseClient, owner: string) {
  const result: Product[] = []
  const pageSize = 50
  for (let start = 0; ; start += pageSize) {
    const { data, error } = await client.from(table).select('*').eq('user_id', owner)
      .order('id').range(start, start + pageSize - 1)
    if (error) throw new SyncError('Could not refresh the cloud library.')
    for (const row of data) result.push(product(row, owner))
    if (data.length < pageSize) break
  }
  return result
}

// Fetch the public catalogue even without a session. Only the signed-in owner's
// additional library requires membership. Private views win on matching IDs.
export async function viewerLibrary(client: SupabaseClient, account?: string) {
  const { data, error } = await client.from('viewer_studio').select('user_id').single()
  if (error || !uuid.test(data?.user_id)) throw new SyncError('Public library unavailable. Try Refresh.')
  const studioId: string = data.user_id
  const published = await listRows(client, studioId)
  if (!account) return { entries: published, studioId, issue: '' }
  try {
    if (account === studioId) {
      await requireMember(client)
      return { entries: published, studioId, issue: '' }
    }
    const personal = await cloudList(client, account)
    const personalIds = new Set(personal.map(entry => entry.id))
    return { entries: [...personal, ...published.filter(p => !personalIds.has(p.id))], studioId, issue: '' }
  } catch (e) {
    return { entries: published, studioId, issue: e instanceof SyncError ? e.message : 'Account unavailable.' }
  }
}

export function canEdit(item: Product, account?: string) {
  return !item.cloud || item.cloud.userId === account
}

export async function cloudFile(client: SupabaseClient, item: Product) {
  if (!item.cloud) throw new SyncError('Choose a cloud model.')
  const { data, error } = await client.storage.from(bucket)
    .download(objectPath(item.cloud.userId, item.id))
  if (error || !data || data.size !== item.bytes) {
    throw new SyncError('Model unavailable in the cloud. Check your connection and refresh.')
  }
  return data
}

export async function cloudSave(client: SupabaseClient, owner: string, item: Product, file: Blob) {
  if (item.cloud && item.cloud.userId !== owner) throw new SyncError('The signed-in account changed.')
  if (!item.settings || !item.view || file.size !== item.bytes) throw new SyncError('Incomplete model or view.')
  const row: Row = {
    user_id: owner, id: item.id, filename: item.filename, bytes: item.bytes,
    thumb: item.thumb, settings: item.settings, view: item.view,
    saved_at: new Date(item.savedAt ?? Date.now()).toISOString(), revision: crypto.randomUUID(),
  }
  const saved = product(row, owner)
  // The model bytes for a UUID never change. A later Save updates only the view.
  // Reusing the object key lets retries recover a partially completed import.
  if (!item.cloud && !item.sample) {
    const key = objectPath(owner, item.id)
    // For multipart uploads the browser uses the blob type, regardless of fileOptions.
    const body = file.slice(0, file.size, 'model/gltf-binary')
    const { error } = await client.storage.from(bucket).upload(key, body, {
      cacheControl: '0', upsert: true,
    })
    if (error) {
      if (/size|too large|exceeded/i.test(error.message)) throw new SyncError('GLB exceeds the cloud upload limit. Save a local copy.')
      throw new SyncError('GLB upload failed. Check your connection and retry.')
    }
  }
  // Compare the revision on updates so a stale device cannot overwrite or
  // silently restore a model changed/deleted on a different device.
  const write = item.cloud
    ? client.from(table).update(row).eq('user_id', owner).eq('id', item.id).eq('revision', item.cloud.revision)
    : client.from(table).insert(row)
  const { error, data } = await write.select('revision').single()
  if (error?.code === '23505' || error?.code === 'PGRST116') throw new SyncError(conflict)
  if (error || data?.revision !== row.revision) throw new SyncError('Cloud save not confirmed. Refresh and retry.')
  return saved
}

export async function cloudDelete(client: SupabaseClient, item: Product, account: string) {
  if (!item.cloud || item.sample) throw new SyncError('Choose an uploaded cloud model.')
  if (!canEdit(item, account)) throw new SyncError('Only the owner can remove a model.')
  const { userId, revision } = item.cloud
  const path = objectPath(userId, item.id)
  const { error, data } = await client.from(table).delete().eq('user_id', userId)
    .eq('id', item.id).eq('revision', revision).select('revision').single()
  if (error || data?.revision !== revision) throw new SyncError(conflict)
  const removed = await client.storage.from(bucket).remove([path])
  if (removed.error || !removed.data.some(object => object.name === path)) {
    // Keep the item discoverable for a retry if storage is temporarily offline.
    await client.from(table).insert({
      user_id: userId, id: item.id, filename: item.filename, bytes: item.bytes,
      thumb: item.thumb, settings: item.settings, view: item.view, revision,
      saved_at: new Date(item.savedAt ?? Date.now()).toISOString(),
    })
    throw new SyncError('Cloud deletion not confirmed. Refresh and retry.')
  }
}
