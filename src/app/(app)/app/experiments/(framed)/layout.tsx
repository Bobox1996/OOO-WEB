import Link from 'next/link'

export default function ExperimentLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-[1660px] pb-4 md:px-6">
      <Link href="/app" className="inline-flex items-center gap-2 px-4 py-4 text-sm uppercase hover:underline">
        ← Apps
      </Link>
      {children}
    </main>
  )
}
