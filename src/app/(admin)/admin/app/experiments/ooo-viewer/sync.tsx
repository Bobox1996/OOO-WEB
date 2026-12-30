import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { createClient } from '@/services/supabase/client'
import { cloudList, SyncError } from './cloud'
import type { Product } from './library'
import s from './viewer.module.css'

type Account = { id: string, email?: string }
type State = {
  user: Account | null
  entries: Product[]
  checking: boolean
  issue: string
  generation: number
}

export function useCloud() {
  const [state, setState] = useState<State>({ user: null, entries: [], checking: true, issue: '', generation: 0 })
  const request = useRef(0)
  const identity = useRef<Account | null>(null)

  const refresh = useCallback(async () => {
    const user = identity.current
    if (!user) return
    const ticket = ++request.current
    try {
      const entries = await cloudList(createClient(), user.id)
      if (request.current === ticket) setState(prev => ({ ...prev, entries, checking: false, issue: '' }))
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
      ++request.current
      clearTimeout(timer)
      const account = identity.current
      setState(prev => ({
        user: account, entries: [], checking: !!account, issue: '',
        // Drop the previous account's canvas, model blob and in-flight UI on sign-out/switch.
        generation: prev.generation + (previous && previous.id !== account?.id ? 1 : 0),
      }))
      if (account) timer = setTimeout(refresh, 0)
    })
    window.addEventListener('focus', refresh)
    window.addEventListener('online', refresh)
    return () => {
      request.current = 0
      clearTimeout(timer)
      data.subscription.unsubscribe()
      window.removeEventListener('focus', refresh)
      window.removeEventListener('online', refresh)
    }
  }, [refresh])

  function update(item: Product, remove = false) {
    if (!item.cloud || item.cloud.userId !== identity.current?.id) return
    ++request.current
    setState(prev => {
      const others = prev.entries.filter(entry => entry.id !== item.id)
      return { ...prev, entries: remove ? others : [item, ...others] }
    })
  }

  return { ...state, ready: !!state.user && !state.checking && !state.issue, refresh, update }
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
            <p>Only this account can access your cloud models. Use the same account on your other devices.</p>
            <button className={s.primary} onClick={saving ? saveOnline : close}>{saving ? 'Save to cloud' : 'Open library'}</button>
          </>}
        <button className={s.secondary} disabled={pending} onClick={signOut}>Sign out on this device</button>
      </> : <>
        <p>Sign in with your OOO app or admin account to access your models on other devices.</p>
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
