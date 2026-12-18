import { cache } from 'react'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { createClient } from '@/services/supabase/server'
import { covers } from '@/app/demo/console/covers'
import { projectDate, projectTitle } from '@/lib/portfolio'
import ProjectPageClient from '@/components/sections/ProjectPageClient'
import type { Project, Image } from '@/types'

type Props = { params: Promise<{ id: string }> }
const getProject = cache(async (id: string) => {
  const supabase = await createClient()
  const { data } = await supabase.from('projects').select('*, images(*)').eq('id', id).single()
  const project = data as (Project & { images: Image[] }) | null
  if (!project) return null
  const images = [...(project.images || [])].sort((a, b) => a.sort_order - b.sort_order)
  // The console cover can differ from the first figure in the curated gallery.
  const cover = images.find(image => image.id === project.cover_image_id) ?? images[0]
  return { ...project, images, cover }
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const project = await getProject((await params).id)
  if (!project) return { title: 'Project not found | OOO' }
  const title = projectTitle(project.title)
  const description = project.description || undefined
  return {
    title, description,
    openGraph: { title, description, images: project.cover ? [project.cover.url] : [] },
  }
}

export default async function ProjectDetail({ params, standalone }: Props & { standalone?: boolean }) {
  const project = await getProject((await params).id)
  if (!project) notFound()
  const { images, cover } = project
  const date = projectDate(project)
  return <>
    <div className="folio-heading"><h1>{project.title}</h1>{project.index && <span>{project.index}</span>}</div>
    <dl className="project-facts"><div><dt>{date.yearIsFiled ? 'Year filed' : 'Year'}</dt><dd>{date.year}</dd></div>
      {project.category && <div><dt>Type</dt><dd>{project.category}</dd></div>}
      {project.team && <div><dt>Team</dt><dd>{project.team}</dd></div>}
    </dl>
    <ProjectPageClient images={images} title={project.title} description={project.description}
      preview={!standalone && cover ? covers[cover.url]?.src : undefined} />
  </>
}
