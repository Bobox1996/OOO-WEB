// Only fetch published covers. Originals and gallery images stay in Storage.
import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import env from '@next/env'
import { createClient } from '@supabase/supabase-js'
import sharp from 'sharp'
import { makeCatalog } from '../src/lib/portfolio.ts'

env.loadEnvConfig(process.cwd())
const origin = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const cache = '.next/cache/console-covers'
const output = 'public/console/covers'
const deadline = Date.now() + 120_000

async function download(url) {
  const remaining = deadline - Date.now()
  if (remaining <= 0) throw new Error('Cover preparation timed out')
  // Keep the abort controller alive through the body read, including when
  // a large original stalls after the storage server sends its headers.
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), Math.min(remaining, 45_000))
  try {
    const res = await fetch(url, { redirect: 'error', signal: controller.signal })
    if (!res.ok) throw new Error('Storage returned ' + res.status)
    return await res.arrayBuffer()
  } finally {
    clearTimeout(timeout)
  }
}

async function prepare(url) {
  // Uploads have unique URLs. Version the recipe as well as the source.
  const file = createHash('sha256').update('webp-1080-v2:' + url).digest('hex').slice(0, 24) + '.webp'
  const path = join(cache, file)
  let image
  try {
    image = await readFile(path)
  } catch {
    const source = sharp(await download(url)).autoOrient()
    // Both windows are landscape. Skip the offscreen ends of tall originals,
    // keeping the LCD's 36.5% focal point and room for the taller card label.
    const { width, height } = (await source.metadata()).autoOrient
    const crop = Math.min(height, Math.ceil(width * .8))
    image = await source.extract({ left: 0, top: Math.round((height - crop) * .365), width, height: crop })
      .resize({ width: 1080, withoutEnlargement: true })
      .webp({ quality: 78 }).toBuffer()
    await writeFile(path, image)
  }
  const tiny = await sharp(image).resize(64, 64, { fit: 'inside' }).webp({ quality: 40 }).toBuffer()
  await copyFile(path, join(output, file))
  return { src: '/console/covers/' + file, placeholder: 'data:image/webp;base64,' + tiny.toString('base64') }
}

async function build() {
  if (!origin || !key) throw new Error('Supabase is not configured')
  const db = createClient(origin, key)
  const { data, error } = await db.from('projects')
    .select('id, title, cover_image_id, images(id, url, sort_order)')
    .eq('hidden', false).abortSignal(AbortSignal.timeout(10000))
  if (error) throw new Error('Could not read the public project catalog')
  const bucket = new URL('/storage/v1/object/public/drawings/', origin).href
  const urls = new Set(makeCatalog(data).map(p => p.cover?.url).filter(url => url?.startsWith(bucket)))
  const pending = Array.from(urls)
  const manifest = {}
  await Promise.all([cache, output, 'build'].map(dir => mkdir(dir, { recursive: true })))
  // Bound downloads and native image decoding even on large build machines.
  async function worker() {
    while (pending.length) {
      const url = pending.pop()
      try {
        manifest[url] = await prepare(url)
      } catch (error) {
        console.warn('Console cover will use Next Image:', error.message)
      }
    }
  }
  await Promise.all(Array.from({ length: 3 }, worker))
  await writeFile('build/console-covers.json', JSON.stringify(manifest))
  console.log('Console covers ready: ' + Object.keys(manifest).length + '/' + urls.size)
}

// A storage outage must not prevent unrelated routes from building.
await build().catch(error => console.warn('Using live console images:', error.message))
