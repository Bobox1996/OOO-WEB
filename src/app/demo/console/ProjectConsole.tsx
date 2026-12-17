import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { getImageProps } from 'next/image'
import { makeCatalog } from '@/lib/portfolio'
import { createClient } from '@/services/supabase/server'
import Console from './Console'
import type { Cover } from './settings'
import styles from './console.module.css'

function readCovers(): Record<string, Cover> {
  try {
    return JSON.parse(readFileSync(join(process.cwd(), 'build/console-covers.json'), 'utf8'))
  } catch {
    return {}
  }
}

const covers = readCovers()

function consoleCover(url: string): Cover {
  // New uploads are live immediately. Both surfaces use the same single
  // rendition (the 2x candidate for a 540px display) until the next build.
  return covers[url] ?? { src: getImageProps({ src: url, alt: '', width: 540, height: 360 }).props.src }
}

export default async function ProjectConsole({ reloadHref }: { reloadHref: string }) {
  const db = await createClient()
  const { data, error } = await db.from('projects').select('*, images(id, url, sort_order)')
    .eq('hidden', false).order('created_at', { ascending: false })
  if (!data?.length) return <main className={styles.message}>
    <h1>Out Of Office Design</h1>
    <p>{error ? 'The project library is unavailable.' : 'No published projects yet.'}</p>
    <a href={reloadHref}>Reload library</a>
  </main>

  const descriptions = new Map<string, string>(data.map(p => [p.id, p.description?.trim() || '']))
  const projects = makeCatalog(data).map(p => ({
    id: p.id,
    title: p.title || 'Untitled project',
    category: p.category?.trim() || 'Unclassified',
    description: descriptions.get(p.id) || '',
    cover: p.cover ? consoleCover(p.cover.url) : undefined,
    images: p.cover ? [p.cover.url, ...p.images.filter(i => i.id !== p.cover?.id).map(i => i.url)] : [],
  }))
  // Fetch the two neighbouring labels while the console model is loading.
  const neighbours = new Set([projects[1]?.cover, projects.at(-1)?.cover])
  neighbours.delete(projects[0].cover)
  return <>
    {Array.from(neighbours, cover => cover?.placeholder &&
      <link key={cover.src} rel="preload" as="image" href={cover.src} fetchPriority="low" />)}
    <Console projects={projects} />
  </>
}
