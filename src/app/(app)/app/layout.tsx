import { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Studio Apps | Out Of Office Design',
  description: 'Interactive experiments by Out Of Office Design.',
}

export default function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="min-h-screen bg-white">
      {children}
    </div>
  )
}
