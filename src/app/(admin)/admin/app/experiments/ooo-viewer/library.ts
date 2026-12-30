export type Lighting = 'Studio' | 'Sunset' | 'Overcast'
export type View = { position: number[], target: number[], fit: number }
export type Settings = { light: Lighting, exposure: number, background: number }
export type Product = {
  id: string
  name: string
  filename: string
  bytes: number
  thumb: string
  sample?: boolean
  settings?: Settings
  view?: View
  savedAt?: number
  cloud?: { userId: string, revision: string }
}

export const defaults: Settings = { light: 'Studio', exposure: 1, background: 0 }
export const backgrounds = ['#e4e4e3', '#fafafa', '#cbc5b9', '#28292c']
export const presets: Lighting[] = ['Studio', 'Sunset', 'Overcast']

// A migrated browser copy stays available offline. Never shadow a cloud entry
// with stale browser data or automatically copy it into another account.
export function combineProducts(local: Product[], remote: Product[]) {
  const ids = new Set(remote.map(item => item.id))
  const pending = local.filter(item => !ids.has(item.id))
  const entries = [...pending, ...remote].sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0))
  const products = [
    ...entries.filter(item => !item.sample),
    ...samples.map(sample => entries.find(item => item.id === sample.id) ?? sample),
  ]
  return { pending, products }
}

export function asset(name: string) {
  const path = '/ooo-viewer/' + name
  const env = globalThis as typeof globalThis & { __oooAssets?: Record<string, string> }
  return env.__oooAssets?.[path] ?? path
}

export const samples: Product[] = [
  ['bloom', 'Bloom Lamp', 1334788],
  ['chair', 'Sling Chair', 513976],
  ['pavilion', 'Courtyard Pavilion', 227860],
].map(([id, name, bytes]) => ({
  id: String(id), name: String(name), bytes: Number(bytes), filename: id + '.glb',
  thumb: asset(id + '.webp'), sample: true
}))

// Listing a library never reads the potentially large GLB payloads.
function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('ooo-product-viewer', 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore('products', { keyPath: 'id' })
      req.result.createObjectStore('files')
    }
    req.onerror = () => reject(req.error)
    req.onsuccess = () => resolve(req.result)
  })
}

async function transaction<T>(mode: IDBTransactionMode, run: (tx: IDBTransaction) => IDBRequest<T>) {
  const db = await database()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(['products', 'files'], mode)
      tx.onabort = () => reject(tx.error)
      const request = run(tx)
      tx.oncomplete = () => resolve(request.result)
    })
  } finally {
    db.close()
  }
}

export async function listProducts(): Promise<Product[]> {
  const all: Product[] = await transaction('readonly', tx => tx.objectStore('products').getAll())
  return all.sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0))
}

export async function readModel(item: Product): Promise<Blob> {
  if (item.sample) {
    const response = await fetch(asset(item.filename))
    if (!response.ok) throw new Error('Sample unavailable. Try reloading the viewer.')
    return response.blob()
  }
  if (item.cloud) throw new Error('Model unavailable offline. Reconnect to your account.')
  const file = await transaction('readonly', tx => tx.objectStore('files').get(item.id))
  if (!file) throw new Error('Model unavailable in this browser.')
  return file
}

export function writeProduct(item: Product, file: Blob) {
  if (item.cloud) throw Error('Cannot store account data in the guest library.')
  return transaction('readwrite', tx => {
    if (!item.sample) tx.objectStore('files').put(file, item.id)
    return tx.objectStore('products').put(item)
  })
}

export function removeProduct(id: string) {
  return transaction('readwrite', tx => {
    tx.objectStore('files').delete(id)
    return tx.objectStore('products').delete(id)
  })
}
