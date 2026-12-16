import { makeCatalog } from '@/lib/portfolio'
import { createClient } from '@/services/supabase/server'
import Console from './Console'
import styles from './console.module.css'

export const metadata = {
  title: 'Project Console | Out Of Office Design',
  robots: { index: false, follow: false },
}

export default async function ConsoleDemo() {
  const db = await createClient()
  const { data, error } = await db.from('projects').select('*, images(id, url, sort_order)')
    .eq('hidden', false).order('created_at', { ascending: false })
  if (!data?.length) return <main className={styles.message}>
    <h1>Out Of Office Design</h1>
    <p>{error ? 'The project library is unavailable.' : 'No published projects yet.'}</p>
    <a href="/demo/console">Reload library</a>
  </main>

  const descriptions = new Map<string, string>(data.map(p => [p.id, p.description?.trim() || '']))
  const projects = makeCatalog(data).map(p => ({
    id: p.id,
    title: p.title || 'Untitled project',
    category: p.category?.trim() || 'Unclassified',
    description: descriptions.get(p.id) || '',
    images: p.cover ? [p.cover.url, ...p.images.filter(i => i.id !== p.cover?.id).map(i => i.url)] : [],
  }))
  return <Console projects={projects} />
}
