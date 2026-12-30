import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { createClient } from '@/services/supabase/client'
import { viewerLibrary, SyncError } from './cloud'
import type { Product } from './library'
import s from './viewer.module.css'

type Account = { id: string, email?: string }
type State = {
  user: Account | null
  studioId?: string
  entries: Product[]
  checking: boolean
  issue: string
  generation: number
}

export function useCloud() {
  const [state, setState] = useState<State>({ user: null, entries: [], checking: true, issue: '', generation: 0 })
  const request = useRef<symbol | null>(null)
  const identity = useRef<Account | null>(null)

  const refresh = useCallback(async () => {
    const user = identity.current
    const ticket = Symbol()
    request.current = ticket
    try {
      const library = await viewerLibrary(createClient(), user?.id)
      if (request.current === ticket) setState(prev => ({ ...prev, ...library, checking: false }))
    } catch (error) {
      if (request.current === ticket) setState(prev => ({ ...prev, checking: false,
        issue: error instanceof SyncError ? error.message : 'Cloud unavailable. Check your connection.' }))
    }
  }, [])

  useEffect(() => {
    const client = createClient()
    // Run network requests outside the Supabase auth event lock.
    let timer: ReturnType<typeof setTimeout> | undefined
    const { data } = client.auth.onAuthStateChange((event, session) => {
      const user = session?.user
      const previous = identity.current
      if (event !== 'INITIAL_SESSION' && user?.id === previous?.id) return
      identity.current = user ? { id: user.id, email: user.email } : null
      request.current = null
      clearTimeout(timer)
      const account = identity.current
      setState(prev => ({
        user: account, entries: [], checking: true, issue: '',
        // Drop the previous account's canvas, model blob and in-flight UI on sign-out/switch.
        generation: prev.generation + (previous && previous.id !== account?.id ? 1 : 0),
      }))
      timer = setTimeout(refresh, 0)
    })
    window.addEventListener('focus', refresh)
    window.addEventListener('online', refresh)
    return () => {
      request.current = null
      clearTimeout(timer)
      data.subscription.unsubscribe()
      window.removeEventListener('focus', refresh)
      window.removeEventListener('online', refresh)
    }
  }, [refresh])

  function update(item: Product, remove = false) {
    if (!item.cloud || item.cloud.userId !== identity.current?.id) return
    request.current = null
    setState(prev => {
      const others = prev.entries.filter(entry => entry.id !== item.id)
      return { ...prev, entries: remove ? others : [item, ...others] }
    })
  }

  const ready = !!state.user && !state.checking && !state.issue
  return { ...state, ready, publishing: ready && state.user?.id === state.studioId, refresh, update }
}

export type Cloud = ReturnType<typeof useCloud>

export function CloudDialog({ cloud, saving, close, saveHere, saveOnline }: {
  cloud: Cloud, saving: boolean, close: () => void, saveHere: () => void, saveOnline: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { dialog.current?.showModal() }, [])

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setPending(true)
    setError('')
    try {
      const { error } = await createClient().auth.signInWithPassword({
        email: String(form.get('email')).trim(), password: String(form.get('password')),
      })
      if (error) setError('Sign-in failed. Check your OOO email and password.')
    } catch { setError('Unable to connect. Please try again.') }
    finally { setPending(false) }
  }

  async function signOut() {
    setPending(true)
    try {
      const { error } = await createClient().auth.signOut({ scope: 'local' })
      if (error) throw error
    } catch { setError('Could not sign out. Try again.') }
    finally { setPending(false) }
  }
  return <dialog className={s.help + ' ' + s.account} ref={dialog} aria-label="Cloud library" onCancel={close}>
    <div>
      <div className={s.label}><h2>{saving ? 'Save model' : 'Cloud library'}</h2>
        <button type="button" className={s.link} onClick={close}>Close</button></div>
      {cloud.user ? <>
        <p>{cloud.user.email}</p>
        {cloud.checking ? <p>Connecting to your library…</p> : cloud.issue ?
          <><p role="alert">{cloud.issue}</p><button className={s.primary} onClick={cloud.refresh}>Retry</button></> :
          <>
            <p>{cloud.publishing
              ? 'This is the OOO studio account. Published models and their saved views are visible to everyone.'
              : 'OOO models are public. Your personal cloud saves are private to this account.'}</p>
            <button className={s.primary} onClick={saving ? saveOnline : close}>{saving ? cloud.publishing ? 'Publish model' : 'Save to cloud' : 'Open library'}</button>
          </>}
        <button className={s.secondary} disabled={pending} onClick={signOut}>Sign out on this device</button>
      </> : <>
        <p>Explore OOO models without signing in. Sign in to manage your cloud library.</p>
        <form onSubmit={login}>
          <label>Email<input name="email" type="email" autoComplete="username" required /></label>
          <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
          <button className={s.primary} type="submit" disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</button>
        </form>
      </>}
      {error && <p role="alert">{error}</p>}
      {saving && !cloud.ready && <button className={s.secondary} disabled={pending || cloud.checking} onClick={saveHere}>Save on this device</button>}
    </div>
  </dialog>
}
