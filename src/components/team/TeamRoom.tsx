'use client'

import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import { useReaderFullscreen } from '@/hooks/useReaderFullscreen'
import { Carousel } from './Carousel'
import { useControls } from './useControls'
import { categories, costume, distance, inLanguage, mod, names, preview, readLook, type Language, type Look, type Member, type Slot } from './roster'
import styles from './team.module.css'

type Props = {
  members: Member[]
  intro: string
  embedded: boolean
  unavailable: boolean
}

function Arrow({ direction }: { direction: number }) {
  return <svg aria-hidden="true" viewBox="0 0 40 24" width="40" height="24" fill="none"
    stroke="currentColor" strokeWidth="1.65" style={{ transform: 'scaleX(' + direction + ')' }}>
    <path d="M2 12h35M26 1l11 11-11 11"/>
  </svg>
}

function LanguageSwitch({ language, setLanguage }: { language: Language; setLanguage: (value: Language) => void }) {
  return <div className={styles.languages} aria-label="Language" role="group">
    <button lang="en" aria-pressed={language === 'en'} onClick={() => setLanguage('en')}>EN</button>
    <span>/</span>
    <button lang="zh" aria-pressed={language === 'zh'} onClick={() => setLanguage('zh')}>中</button>
  </div>
}

function Wardrobe({ draft, choose, row, cancel, reset, save }: {
  draft: Look; choose: (slot: Slot, index: number) => void; row: Slot
  cancel: () => void; reset: () => void; save: () => void
}) {
  return <section className={styles.closet} aria-label="Dress up">
    <div className={styles.rack}>
      <header><h2>DRESS UP</h2>
        <button aria-label="Cancel changes" onClick={cancel} className={styles.close}>×</button>
      </header>
      {categories.map(({ key, label, items }, r) => {
        const offset = r === 0 ? 1 : 0
        return <div className={styles.row} data-current={r === row} role="group" aria-label={label} key={key}>
          <div className={styles.label}>
            <h3>{label}</h3>
            {r === 0 && draft[0] > 0
              ? <button onClick={() => choose(0, 0)}>Remove</button>
              : <span>{items[draft[r] - offset]}</span>}
          </div>
          <div className={styles.items}>
            {items.map((name, i) => <button key={name} title={name} aria-label={name}
              aria-pressed={draft[r] === i + offset}
              onClick={() => choose(r as Slot, !r && draft[r] === i + 1 ? 0 : i + offset)}>
              <Image src={`/team/${key}-${i}.webp`} alt="" unoptimized width={224} height={224} draggable={false}/>
            </button>)}
          </div>
        </div>
      })}
      <footer>
        <button onClick={reset}>Reset</button>
        <button className={styles.done} onClick={save}>Done <span>✓</span></button>
      </footer>
    </div>
  </section>
}

function Details({ member, content, language, setLanguage, close }: {
  member: Member | null; content: string; language: Language
  setLanguage: (value: Language) => void; close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [portrait, setPortrait] = useState(member?.backupPortrait || member?.portrait_url)
  // Show the bundled cutout immediately while the current CMS photo loads.
  useEffect(() => {
    if (!member?.portrait_url || !member.backupPortrait || member.portrait_url === member.backupPortrait) return
    const photo = new window.Image()
    photo.onload = () => setPortrait(member.portrait_url)
    photo.src = member.portrait_url
    return () => { photo.onload = null }
  }, [member])
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  const [primary, secondary] = member ? names(member) : ['OUT OF OFFICE', '在野实践']
  const paragraphs = member ? content.split(/\n\s*\n/) : [content]
  return <dialog ref={ref} className={member ? styles.memberSheet : styles.details} aria-label={primary} onCancel={close}
    onClick={e => { if (e.target === e.currentTarget) close() }}>
    <article>
      <header>
        {member && <button className={styles.back} onClick={close} aria-label="Close"><Arrow direction={-1}/> TEAM</button>}
        <LanguageSwitch language={language} setLanguage={setLanguage} />
        {!member && <button className={styles.close} onClick={close} aria-label="Close">×</button>}
      </header>
      <div key={language} className={styles.reading}>
        {portrait && <div className={styles.portrait}>
          <Image src={portrait} unoptimized width={420} height={420} alt={primary} loading="eager"
            onError={() => setPortrait(portrait === member?.backupPortrait ? null : member?.backupPortrait)} />
        </div>}
        <div>
          <h2>{primary} <span lang="zh">{secondary}</span></h2>
          {paragraphs.map((paragraph, i) => <p key={i} lang={language}>{paragraph}</p>)}
        </div>
      </div>
    </article>
  </dialog>
}

const two = (v: number) => String(v).padStart(2, '0')

export default function TeamRoom({ members, intro, embedded, unavailable }: Props) {
  const [cursor, setCursor] = useState(0)
  const [language, setLanguage] = useState<Language>('en')
  const [looks, setLooks] = useState<Record<string, Look>>({})
  const [draft, setDraft] = useState<Look | null>(null)
  const [row, setRow] = useState<Slot>(0)
  const [detail, setDetail] = useState<'member' | 'studio' | null>(null)
  const selected = mod(cursor, members.length || 1)
  const member = members[selected]
  const [primary, secondary] = member ? names(member) : []
  const studio = inLanguage(intro, language)
  const bio = inLanguage(member?.description, language)
  const [role, summary] = bio.split(/\n\s*\n/)
  const change = (delta: number) => setCursor(v => v + delta)
  const profile = () => setDetail('member')
  const readingProfile = detail === 'member'
  useReaderFullscreen(readingProfile, () => setDetail(null))

  // Keep this same frame and its cursor, outfit and language alive as the
  // console enlarges the selected profile and returns to the roster.
  useEffect(() => {
    if (!embedded || parent === window) return
    parent.postMessage({ type: 'ooo:team-profile', open: readingProfile }, location.origin)
  }, [embedded, readingProfile])

  useEffect(() => {
    const load = () => setLooks(Object.fromEntries(members.map(m => [m.id, readLook(m.id)])))
    const id = requestAnimationFrame(load)
    window.addEventListener('storage', load)
    return () => {
      cancelAnimationFrame(id)
      window.removeEventListener('storage', load)
    }
  }, [members])

  function dress() {
    setRow(0)
    setDraft(looks[member.id] || costume(member.id).initial)
  }
  function choose(slot: Slot, value: number) {
    if (!draft) return
    const next: Look = [...draft]
    next[slot] = value
    setRow(slot)
    setDraft(next)
  }
  function save() {
    if (!draft) return
    setLooks(previous => ({ ...previous, [member.id]: draft }))
    try { localStorage.setItem('ooo:look:' + member.id, JSON.stringify(draft)) } catch {}
    setDraft(null)
  }
  function back() {
    if (embedded && window.parent !== window) parent.postMessage({ type: 'ooo:team-exit' }, location.origin)
  }

  useControls(key => {
    if (detail) {
      if (key === 'KeyB' || key === 'KeyA') setDetail(null)
      else if (key === 'Left' || key === 'Right') setLanguage(key === 'Left' ? 'en' : 'zh')
      else document.querySelector('.' + styles.reading)?.scrollBy({ top: key === 'Down' ? 86 : -86 })
      return
    }
    if (!member) {
      if (key === 'KeyB') back()
      return
    }
    if (draft) {
      if (key === 'KeyB') setDraft(null)
      if (key === 'KeyA') save()
      if (key === 'Up' || key === 'Down') setRow(mod(row + (key === 'Up' ? -1 : 1), 3) as Slot)
      if (key === 'Left' || key === 'Right') choose(row, mod(draft[row] + (key === 'Left' ? -1 : 1), row === 0 ? 5 : 4))
      return
    }
    if (key === 'Left' || key === 'Right') change(key === 'Left' ? -1 : 1)
    if (key === 'Up' && intro) setDetail('studio')
    if (key === 'Down') profile()
    if (key === 'KeyA') dress()
    if (key === 'KeyB') back()
  }, embedded)

  return <main className={styles.room} data-dressing={!!draft} data-embedded={embedded}>
    <header className={styles.intro}>
      <h1>TEAM</h1>
      {intro && <button className={styles.statement} onClick={() => setDetail('studio')} aria-label="Read studio introduction">
        <span lang={language}>{preview(studio, language)}</span><b aria-hidden="true">↗</b>
      </button>}
      <LanguageSwitch language={language} setLanguage={setLanguage} />
    </header>

    {member ? <>
      <div className={styles.stage}>
        <Carousel members={members} looks={looks} cursor={cursor} change={change} dress={dress} draft={draft} profile={profile} />
        {draft && <Wardrobe draft={draft} choose={choose} row={row} cancel={() => setDraft(null)}
          reset={() => setDraft(costume(member.id).initial)} save={save} />}
      </div>

      <section className={styles.identity} aria-label="Selected member" aria-live="polite" aria-atomic="true">
        <div className={styles.name}>
          {!draft && members.length > 1 && <button aria-label="Previous member" onClick={() => change(-1)}><Arrow direction={-1} /></button>}
          <button className={styles.person} aria-label={'View profile of ' + primary} onClick={profile}>
            <strong>{primary}</strong><span lang="zh">{secondary}</span>
          </button>
          {!draft && members.length > 1 && <button aria-label="Next member" onClick={() => change(1)}><Arrow direction={1} /></button>}
        </div>
        <p className={styles.role} lang={language}>{role}</p>
        <p className={styles.summary} lang={language}>{preview(summary, language)}</p>
        <button className={styles.profile} onClick={profile}>{language === 'en' ? 'Profile' : '个人介绍'} ↗</button>
      </section>

      <footer className={styles.tools}>
        <div className={styles.controls}>
          <span><kbd>←</kbd><kbd>→</kbd> {draft ? 'Item' : 'Select'}</span>
          <span><kbd>A</kbd> {draft ? 'Done' : 'Dress up'}</span>
          {draft ? <span><kbd>B</kbd> Cancel</span> : <span><kbd>↓</kbd> Profile</span>}
        </div>
        <div className={styles.counter}>
          <span>{two(selected+1)}</span>
          <div>{members.map((m,i) => <button key={m.id} aria-label={'Go to ' + names(m)[0]}
            disabled={!!draft} aria-pressed={i===selected} onClick={() => change(distance(i, cursor, members.length))} />)}</div>
          {two(members.length)}
        </div>
      </footer>
    </> : <p className={styles.empty} role="status">{unavailable
      ? 'The team directory could not be loaded. Please refresh to try again.' : 'No team members yet.'}</p>}

    {detail && <Details member={detail === 'member' ? member : null} content={detail === 'member' ? bio : studio}
      language={language} setLanguage={setLanguage} close={() => setDetail(null)} />}
  </main>
}
