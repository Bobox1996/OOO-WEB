import { ProjectDialog } from '@/components/sections/ProjectActions'
import '@/app/(marketing)/portfolio.css'

export default async function ProjectLayout({ children, params }: {
  children: React.ReactNode
  params: Promise<{ id: string }>
}) {
  return <ProjectDialog id={(await params).id}>{children}</ProjectDialog>
}
