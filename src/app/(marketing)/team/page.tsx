import { createClient } from '@/services/supabase/server'
import TeamRoom from '@/components/team/TeamRoom'
import { intro as savedIntro, members as savedMembers } from '@/lib/drive-in-snapshot.json'

export const metadata = { title: 'Team | Out Of Office Design' }

function temporaryFailure(status: number) {
  return status === 0 || status === 408 || status >= 500
}

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ console?: string }> }) {
  const supabase = await createClient()
  const deadline = AbortSignal.timeout(4500)
  const [people, intro, query] = await Promise.all([
    supabase.from('team_members').select('id,first_name,last_name,portrait_url,description')
      .order('created_at', { ascending: true }).abortSignal(deadline),
    supabase.from('team_description').select('content').limit(1).abortSignal(deadline).maybeSingle(),
    searchParams,
  ])

  // Respect an empty roster or an access error. Reuse the site's public snapshot
  // only when the service is unreachable, never to override a CMS edit.
  const members = temporaryFailure(people.status) ? savedMembers : people.data ?? []
  const content = temporaryFailure(intro.status) ? savedIntro : intro.data?.content
  const portraits = new Map(savedMembers.map(m => [m.id, m.portrait_url]))
  return <TeamRoom members={members.map(m => ({ ...m, backupPortrait: portraits.get(m.id) }))}
    intro={content || ''} unavailable={Boolean(people.error)} embedded={query.console === '1'} />
}
