import { ProjectActions } from '@/components/sections/ProjectActions'
import ProjectDetail from './ProjectDetail'

export { generateMetadata } from './ProjectDetail'

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ console?: string }> }

export default async function ProjectPage({ params, searchParams }: Props) {
  const embedded = (await searchParams).console === '1'
  return <main className="folio-page project-page" data-embedded={embedded}>
    {!embedded && <ProjectActions id={(await params).id} />}
    <ProjectDetail params={params} standalone={!embedded} />
  </main>
}
