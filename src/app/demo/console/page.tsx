import ProjectConsole from './ProjectConsole'

export const metadata = {
  title: 'Project Console | Out Of Office Design',
  robots: { index: false, follow: false },
}

export default function ConsoleDemo() {
  return <ProjectConsole reloadHref="/demo/console" />
}
