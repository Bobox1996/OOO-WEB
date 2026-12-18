'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { projectHref } from '@/lib/portfolio'

// A shared page can paint before its click handlers have loaded.
const subscribe = () => () => {}
export function ProjectActions({ id, close }: { id: string; close?: () => void }) {
  const interactive = useSyncExternalStore(subscribe, () => true, () => false)
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState('')
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 2200)
    return () => window.clearTimeout(timer)
  }, [copied])
  useEffect(() => {
    if (manual) input.current?.select()
  }, [manual])

  async function copy() {
    const url = new URL(projectHref(id), location.origin).href
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setManual('')
    } catch {
      // Some in-app browsers only allow copying a selection by hand.
      setManual(url)
      input.current?.select()
    }
  }

  return <div className="project-actions">
    {close ? <button type="button" onClick={close}>← Back to cartridge</button>
      : <Link href="/works">← Works</Link>}
    <button type="button" disabled={!interactive} onClick={copy} className="copy-link">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {copied ? <path d="M4 12l5 5L20 6" /> : <>
          <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.75 1.75" />
          <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.75-1.75" />
        </>}
      </svg>
      <span aria-live="polite">{copied ? 'Copied' : 'Copy link'}</span>
    </button>
    {manual && <input ref={input} readOnly aria-label="Project link" value={manual}
      onFocus={e => e.currentTarget.select()} onClick={e => e.currentTarget.select()} />}
  </div>
}

export function ProjectDialog({ id, children }: { id: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const router = useRouter()
  const close = () => router.back()
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    dialog.focus({ preventScroll: true })
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} className="portfolio project-dialog" aria-label="Project details"
    onCancel={e => { e.preventDefault(); close() }}
    onClick={e => { if (e.target === e.currentTarget) close() }}
    onKeyDown={e => {
      if (e.key === 'b' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) close()
    }}>
    <div className="folio-page project-page">
      <ProjectActions id={id} close={close} />
      {children}
    </div>
  </dialog>
}
