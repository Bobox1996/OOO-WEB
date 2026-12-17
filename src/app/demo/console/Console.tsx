'use client'

import { useEffect, useEffectEvent, useRef, useState } from 'react'
import Image from 'next/image'
import StudioLogo from '@/components/layout/StudioLogo'
import { useReaderFullscreen } from '@/hooks/useReaderFullscreen'
import { folio } from '@/lib/portfolio'
import { modelMedia, previewSwipe, settings, wrap, type Cover, type Key, type Project } from './settings'
import type { Machine } from './scene'
import ConsoleLoader from './ConsoleLoader'
import styles from './console.module.css'

type View = 'Team' | 'Profile' | 'App' | 'Project' | null
const adminHoldMs = 5000
const { display, face } = settings
const displayBox = {
  left: (1 - display.width / face.width) * 50 + '%',
  top: ((face.height - display.height) / 2 - display.y) / face.height * 100 + '%',
  width: display.width / face.width * 100 + '%',
  height: display.height / face.height * 100 + '%',
}

function useAdminHold(view: View, blocked: boolean) {
  const pending = useRef<{ source: number | 'keyboard'; timer: number } | null>(null)
  const [holding, setHolding] = useState(false)

  // Only the input that started the hold can release it as a short press.
  function end(source?: number | 'keyboard') {
    const hold = pending.current
    if (!hold || (source !== undefined && hold.source !== source)) return false
    window.clearTimeout(hold.timer)
    pending.current = null
    setHolding(false)
    return true
  }

  function start(source: number | 'keyboard') {
    if (pending.current) return
    setHolding(true)
    const timer = window.setTimeout(() => {
      end()
      window.location.assign('/admin/login')
    }, adminHoldMs)
    pending.current = { source, timer }
  }

  useEffect(() => {
    const cancel = () => end()
    window.addEventListener('blur', cancel)
    document.addEventListener('visibilitychange', cancel)
    return () => {
      cancel()
      window.removeEventListener('blur', cancel)
      document.removeEventListener('visibilitychange', cancel)
    }
  }, [view, blocked])

  return { start, end, holding }
}

function makeClick() {
  let context: AudioContext | undefined
  function unlock() {
    try {
      context ??= new AudioContext()
      if (context.state === 'suspended') void context.resume().catch(() => {})
    } catch { /* Audio is optional. */ }
  }
  return {
    unlock,
    play() {
      unlock()
      if (!context || context.state !== 'running') return
      const t = context.currentTime
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.type = 'triangle'
      oscillator.frequency.setValueAtTime(1200, t)
      oscillator.frequency.exponentialRampToValueAtTime(175, t + .023)
      gain.gain.setValueAtTime(.115, t)
      gain.gain.exponentialRampToValueAtTime(.0001, t + .032)
      oscillator.connect(gain).connect(context.destination)
      oscillator.start(t)
      oscillator.stop(t + .034)
    },
    dispose() { void context?.close().catch(() => {}) },
  }
}

// Only non-cover gallery photos need a responsive Next Image request.
const sizes = '(max-width: 700px) 100vw, (max-height: 540px) 65vw, (max-aspect-ratio: 25/26) min(74vw, 62vh), min(48vw, 80vh)'

// Only the embedded app needs compact form controls.
function fitApp(frame: HTMLIFrameElement) {
  const doc = frame.contentDocument
  if (!doc) return
  const sheet = doc.createElement('style')
  sheet.textContent = `
    html { overscroll-behavior: contain }
    h1.text-display { font-weight: 440; letter-spacing: normal; line-height: 1.06 }
  `
  if (doc.location.pathname === '/app/login') sheet.textContent += `
    header { display: none }
    .mb-12 { margin-bottom: 12px; margin-top: 10px }
    h1.text-display { font-size: clamp(15px, 4vw, 21px) }
    h1.text-display br { display: none }
    form label, form button { font: 11px/1.3 var(--studio-font) }
    form > div { margin-bottom: 8px; padding-top: 0 }
    form input, form button[type=submit] { padding-block: 8px; font-size: 13px }
    @media (max-height: 260px) {
      .px-6 { padding-inline: 12px }
      .mb-12 { margin: 6px 0 4px }
      form > div { margin-bottom: 5px }
      form > div:has(> label) { display: grid; grid-template-columns: 72px minmax(0, 1fr); align-items: center }
      form label { font-size: 10px; margin: 0 }
      form input { min-width: 0; font-size: 16px; line-height: 1.2; padding-block: 5px }
      form input::placeholder { font-size: 12px }
      form button[type=submit] { font-size: 11px; padding-block: 7px }
    }
  `
  doc.head.appendChild(sheet)
}

function Photo({ url, title, cover, onReady }: {
  url: string; title: string; cover?: Cover; onReady: () => void
}) {
  const [state, setState] = useState<'preview' | 'original' | 'failed'>('preview')
  if (state === 'failed') return <span>Image unavailable</span>
  const original = state === 'original'
  // Keep Next's deployment query from making this a different cache key
  // than the versioned URL already fetched by the WebGL label.
  return <Image src={url} overrideSrc={original ? undefined : cover?.src} alt={title} fill
    style={{ objectFit: 'cover', objectPosition: 'var(--photo-position)' }}
    unoptimized={!!cover || original} sizes={cover ? undefined : sizes}
    placeholder={cover?.placeholder} loading="eager" fetchPriority="high"
    onLoad={onReady}
    onError={() => {
      if (original) { setState('failed'); onReady() }
      else setState('original')
    }} />
}

function Screen({ project, photo, view, close, open, next, onPhotoReady, handheld, navigate }: {
  handheld: boolean; navigate: (key: Key) => void
  onPhotoReady: () => void
  project: Project; photo: number; view: View; close: () => void; open: () => void; next: () => void
}) {
  const url = project.images[photo]
  const title = project.title
  const reader = view === 'Profile' ? 'Team' : view
  const preview = reader === 'Project' && project.cover?.placeholder ? project.cover.src : null
  const expanded = view === 'Project' || view === 'Profile'
  const gesture = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  return <div className={styles.screen} style={expanded || handheld ? undefined : displayBox} data-project={project.id}>
    <div className={styles.preview} hidden={!!view}
      onPointerDown={e => {
        gesture.current = handheld && e.pointerType === 'touch' && e.isPrimary
          ? { x: e.clientX, y: e.clientY, moved: false } : null
      }}
      onPointerCancel={() => { gesture.current = null }}
      onPointerUp={e => {
        const start = gesture.current
        if (!start || !e.isPrimary) return
        const key = previewSwipe(e.clientX - start.x, e.clientY - start.y)
        if (!key) return
        start.moved = true
        navigate(key)
      }}
      onClickCapture={e => {
        if (e.detail && gesture.current?.moved) e.stopPropagation()
      }}>
      <div className={styles.photo}>
        <button className={styles.cover} onClick={open} aria-label="Open project">
          {url ? <Photo key={url} url={url} title={title} cover={photo === 0 ? project.cover : undefined}
            onReady={onPhotoReady} /> : <span>Image unavailable</span>}
        </button>
        {project.images.length > 1 && <button className={styles.photoIndex} onClick={next} aria-label="Next image">
          {folio(photo)} / {folio(project.images.length - 1)}　→
        </button>}
      </div>
      <button className={styles.info} onClick={open} aria-label={'Open ' + title}>
        <span className={styles.category}>{project.category}</span>
        <span className={styles.title} data-long={title.length > 33}>{title}</span>
        <span className={styles.description}>{project.description || 'No project description available.'}</span>
        <span className={styles.open} aria-hidden="true">↗</span>
      </button>
    </div>
    {reader && <div className={styles.reader}>
      {view !== 'Profile' && <div className={styles.exit}>
        <button onClick={close} aria-label="Back to cartridge">← &nbsp; {handheld && !expanded ? 'Works' : 'Back to cartridge'}</button>
        {view === 'Team' && <a href="/team">Full screen ↗</a>}
        {view === 'Project' && <span><kbd>B</kbd> / <kbd>Esc</kbd></span>}
      </div>}
      <iframe key={reader} title={reader}
        style={preview ? { background: 'center / contain no-repeat url("' + preview + '")' } : undefined}
        onLoad={e => {
          if (reader === 'App') fitApp(e.currentTarget)
          if (reader === 'Project') e.currentTarget.focus()
        }}
        src={reader === 'Project' ? '/project/' + project.id + '?console=1' : reader === 'Team' ? '/team?console=1' : '/app'} />
    </div>}
  </div>
}

export default function Console({ projects }: { projects: Project[] }) {
  const stage = useRef<HTMLElement>(null)
  const faceRef = useRef<HTMLDivElement>(null)
  const rail = useRef<HTMLDivElement>(null)
  const machine = useRef<Machine | null>(null)
  const audio = useRef<ReturnType<typeof makeClick> | null>(null)
  const goal = useRef(0)
  const [selected, setSelected] = useState(0)
  const [loaded, setLoaded] = useState(0)
  const [photo, setPhoto] = useState(0)
  const [view, setView] = useState<View>(null)
  const [muted, setMuted] = useState(false)
  const [model, setModel] = useState<'detecting' | 'loading' | 'ready' | 'failed' | 'flat' | 'handheld'>('detecting')
  const handheld = model === 'handheld'
  // An embedded preview is already usable while the full cover is in flight.
  const [photoReady, setPhotoReady] = useState(!projects[0].images[0] || !!projects[0].cover?.placeholder)
  const status = model === 'detecting' || (model === 'ready' && !photoReady) ? 'loading' : model
  const blocked = status === 'loading' || status === 'failed'
  const enable3D = model === 'loading' || model === 'ready'
  const count = projects.length
  const team = view === 'Team' || view === 'Profile'
  const expanded = view === 'Project' || view === 'Profile'
  const project = projects[view === 'Project' ? selected : loaded]
  useReaderFullscreen(expanded, () => press('KeyB'))

  // A phone has a flexible LCD and physical controls sized for touch. Skip
  // fetching the fixed-aspect WebGL model unless the viewport needs it.
  useEffect(() => {
    const query = window.matchMedia(modelMedia)
    const sync = () => {
      setModel(query.matches ? 'loading' : 'handheld')
      setLoaded(wrap(goal.current, count))
    }
    queueMicrotask(sync)
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [count])

  useEffect(() => {
    machine.current?.setTeamMode(team)
  }, [team])

  useEffect(() => {
    const sound = makeClick()
    audio.current = sound
    try { if (localStorage.getItem('ooo-muted') === '1') queueMicrotask(() => setMuted(true)) } catch {}
    return () => sound.dispose()
  }, [])

  // Never substitute an unfinished console on a stalled connection.
  useEffect(() => {
    if (status !== 'loading') return
    const timeout = window.setTimeout(() => setModel('failed'), 30000)
    return () => window.clearTimeout(timeout)
  }, [status])

  useEffect(() => {
    if (!enable3D) return
    let alive = true
    const host = stage.current!
    const fail = () => {
      if (!alive) return
      setLoaded(wrap(goal.current, count))
      setModel('failed')
    }
    host.addEventListener('webglcontextlost', fail, true)
    import('./scene').then(async ({ createMachine }) => {
      if (!alive) return
      const scene = await createMachine(host, faceRef.current!, rail.current!, projects, index => {
        if (!alive || index !== wrap(goal.current, count)) return
        setLoaded(index)
        setPhoto(0)
      }, () => {
        if (alive) setModel('ready')
      })
      if (!alive) return scene.dispose()
      machine.current = scene
      scene.setTeamMode(host.dataset.team === 'true')
      scene.select(goal.current)
    }).catch(error => { console.warn('Console model unavailable', error); fail() })
    return () => {
      alive = false
      host.removeEventListener('webglcontextlost', fail, true)
      machine.current?.dispose()
      machine.current = null
    }
  }, [projects, count, enable3D])

  function click() {
    if (!muted) audio.current?.play()
  }

  function select(delta: number) {
    const index = wrap(goal.current + delta, count)
    if (!delta || index === wrap(goal.current, count)) return
    setView(null)
    goal.current += delta
    setSelected(index)
    if (machine.current) machine.current.select(goal.current)
    else {
      setLoaded(index)
      setPhoto(0)
    }
    click()
  }

  function browse(delta: number) {
    if (view || loaded !== selected || project.images.length < 2) return
    setPhoto(v => wrap(v + delta, project.images.length))
  }

  useEffect(() => {
    if (!team && view !== 'Project') return
    const message = (event: MessageEvent) => {
      if (event.origin !== location.origin || event.source !== faceRef.current?.querySelector('iframe')?.contentWindow) return
      const type = event.data?.type
      if (team && type === 'ooo:team-profile') setView(event.data.open ? 'Profile' : 'Team')
      if ((team && type === 'ooo:team-exit') || (view === 'Project' && type === 'ooo:project-exit')) setView(null)
    }
    window.addEventListener('message', message)
    return () => window.removeEventListener('message', message)
  }, [team, view])

  function press(key: Key, direction = 1) {
    machine.current?.press(key)
    if (key === 'Body') return
    if (team && key !== 'Team' && key !== 'App') {
      const action = key === 'Crank' ? (direction < 0 ? 'Left' : 'Right') : key
      if (key === 'Crank') machine.current?.turn(direction)
      faceRef.current?.querySelector('iframe')?.contentWindow?.postMessage({ type: 'ooo:team', action }, location.origin)
      click()
      return
    }
    if (key === 'Up' || key === 'Down' || key === 'Crank') return select(key === 'Up' ? -1 : 1)
    click()
    if (key === 'Team' || key === 'App') setView(v => v === key ? null : key)
    if (key === 'KeyA') setView('Project')
    if (key === 'KeyB') {
      if (view) setView(null)
      else browse(-1)
    }
    if (key === 'Left' || key === 'Right') browse(key === 'Left' ? -1 : 1)
  }

  // Keep wheel inertia across React renders. A reversal always gets a fresh detent.
  const wheel = useRef({ last: 0, step: 0, dir: 0, sum: 0, speed: 0 })
  const swipe = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const lastTap = useRef(-Infinity)

  const aHold = useAdminHold(view, blocked)
  const aTap = useRef(false)
  const aLabel = view === 'Team' ? 'A · Dress up or save' : 'A · Open project'
  const keyboard = useEffectEvent((e: KeyboardEvent) => {
    if (e.type === 'keyup') {
      if (e.key.toLowerCase() === 'a' && aHold.end('keyboard')) press('KeyA')
      return
    }
    if (blocked || e.metaKey || e.altKey || e.ctrlKey) return
    const keys: Record<string, Key> = {
      ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right',
      a: 'KeyA', b: 'KeyB', Escape: 'KeyB',
    }
    const key = keys[e.key]
    if (!key || (view === 'Project' && key !== 'KeyB')) return
    if (e.repeat && (key === 'KeyB' || key === 'KeyA')) return
    e.preventDefault()
    const inRail = rail.current?.contains(e.target as Node)
    if (key === 'KeyA' && !expanded) aHold.start('keyboard')
    else if (!team && inRail && (key === 'Left' || key === 'Right')) select(key === 'Left' ? -1 : 1)
    else press(key)
    if (inRail) (rail.current?.children[wrap(goal.current, count)] as HTMLElement)?.focus({ preventScroll: true })
  })
  useEffect(() => {
    const handle = (event: KeyboardEvent) => keyboard(event)
    window.addEventListener('keydown', handle)
    window.addEventListener('keyup', handle)
    return () => {
      window.removeEventListener('keydown', handle)
      window.removeEventListener('keyup', handle)
    }
  }, [])

  const upcoming = projects[selected].cover?.src

  const crankDrag = useRef<{ y: number; moved: boolean } | null>(null)
  function keyButton(key: Key, label: string, text?: string) {
    return <button key={key} type="button" className={styles[key]} title={label} aria-label={label}
      aria-pressed={key === 'Team' || key === 'App' ? view === key : undefined}
      onPointerDown={e => {
        if (key !== 'Crank' || view !== 'Team') return
        e.currentTarget.setPointerCapture(e.pointerId)
        crankDrag.current = { y: e.clientY, moved: false }
      }}
      onPointerMove={e => {
        const start = crankDrag.current
        if (key !== 'Crank' || !start || view !== 'Team' || !e.buttons) return
        const dy = e.clientY - start.y
        if (Math.abs(dy) < (start.moved ? 46 : 17)) return
        crankDrag.current = { y: e.clientY, moved: true }
        press('Crank', Math.sign(dy))
      }}
      onPointerCancel={() => { crankDrag.current = null }}
      onClick={e => {
        if (key !== 'Crank' || !e.detail || !crankDrag.current?.moved) press(key)
        crankDrag.current = null
      }}>{text && <span>{text}</span>}</button>
  }

  const consoleView = <main inert={blocked} ref={stage}
    className={handheld && !expanded ? styles.stage + ' ' + styles.handheld : styles.stage}
    data-render={status} data-selected={selected} data-team={team} data-expanded={expanded}
    data-loaded={loaded} style={{ backgroundColor: settings.background }}
    onPointerDownCapture={() => { if (!muted) audio.current?.unlock() }}
    onWheel={e => {
      if (expanded || e.ctrlKey || e.metaKey || (e.target as HTMLElement).closest('iframe')) return
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
      if (!delta) return
      const w = wheel.current, time = performance.now(), dir = Math.sign(delta)
      const speed = Math.abs(delta) * (e.deltaMode ? 20 : 1)
      const fresh = dir !== w.dir || time - w.last > 140
      if (fresh) { w.sum = 0; w.step = -Infinity }
      w.last = time
      w.dir = dir
      const decaying = speed < w.speed && speed < 38
      w.speed = speed
      if (time - w.step < 120 || (decaying && w.step > 0)) return
      w.sum += speed
      if (w.sum >= (w.step > 0 ? 78 : 21)) {
        w.step = time
        w.sum = 0
        if (view === 'Team') press('Crank', dir)
        else select(dir)
      }
    }}
    >
    {upcoming && selected !== loaded && <link rel="preload" as="image" href={upcoming} fetchPriority="high" />}
    <h1 className="sr-only">Out Of Office Design — Project Console</h1>
    <div className={styles.face} ref={faceRef}>
      <div className={styles.shell} onClick={() => press('Body')} aria-hidden="true" />
      <Screen project={project} view={view} photo={photo} next={() => press('Right')} handheld={handheld} navigate={press}
        onPhotoReady={() => setPhotoReady(true)}
        open={() => press('KeyA')} close={() => { click(); setView(null) }} />
      <div className={styles.brand}><StudioLogo className={styles.logo} />
        <span>OUT OF<br/>OFFICE DESIGN</span>
      </div>
      {keyButton('Up', view === 'Team' ? 'Studio introduction' : 'Previous cartridge')}
      {keyButton('Down', view === 'Team' ? 'Member profile' : 'Next cartridge')}
      {keyButton('Left', view === 'Team' ? 'Previous member' : 'Previous photo')}
      {keyButton('Right', view === 'Team' ? 'Next member' : 'Next photo')}
      <button type="button" className={styles.KeyA} title={aLabel} aria-label={aLabel}
        onPointerDown={e => {
          if (!e.isPrimary || e.button !== 0) return
          aTap.current = false
          e.currentTarget.setPointerCapture(e.pointerId)
          aHold.start(e.pointerId)
        }}
        onPointerMove={e => {
          // Touch pointers stay captured even after sliding off the button.
          if (aHold.holding && !e.currentTarget.contains(document.elementFromPoint(e.clientX, e.clientY))) {
            aHold.end(e.pointerId)
          }
        }}
        onPointerUp={e => { aTap.current = aHold.end(e.pointerId) }}
        onPointerCancel={e => aHold.end(e.pointerId)}
        onLostPointerCapture={e => aHold.end(e.pointerId)}
        onContextMenu={e => e.preventDefault()}
        onClick={e => {
          if (!e.detail || aTap.current) press('KeyA')
          aTap.current = false
        }}>
        <span>A</span>
        {aHold.holding && <svg aria-hidden="true" viewBox="0 0 100 100" style={{ animationDuration: adminHoldMs + 'ms' }}>
          <circle cx="50" cy="50" r="43" pathLength="100" />
        </svg>}
      </button>
      {keyButton('KeyB', view === 'Team' ? 'B · Cancel or back' : 'B · Back or previous image', 'B')}
      {keyButton('Team', 'Team', 'TEAM')}
      {keyButton('App', 'App', 'APP')}
      {keyButton('Crank', 'Turn crank')}
      <button className={styles.sound} onClick={() => {
        try { localStorage.setItem('ooo-muted', muted ? '0' : '1') } catch {}
        if (muted) audio.current?.play()
        setMuted(!muted)
      }} aria-label={muted ? 'Enable sound' : 'Mute sound'} title={muted ? 'Enable sound' : 'Mute sound'}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 9h4l5-4v14l-5-4H3Z" fill="currentColor"/>
          <path d={muted ? 'm16 9 6 6m0-6-6 6' : 'M15 8q4 4 0 8m3-11q7 7 0 14'} stroke="currentColor" strokeWidth="2" fill="none"/>
        </svg>
        <span data-off={muted} />
      </button>
      <div className={styles.serial}>OOO–01</div>
    </div>
    <div className={styles.rail} aria-label="Project cartridges" role="group" ref={rail} inert={team || expanded}
      onPointerDown={e => { swipe.current = { x: e.clientX, y: e.clientY, moved: false } }}
      onPointerCancel={() => { swipe.current = null }}
      onPointerMove={e => {
        const start = swipe.current
        if (!start || !e.buttons) return
        const dx = e.clientX - start.x, dy = e.clientY - start.y
        const delta = Math.abs(dx) >= Math.abs(dy) ? dx : dy
        if (Math.abs(delta) < (start.moved ? 98 : 32)) return
        start.moved = true
        start.x = e.clientX
        start.y = e.clientY
        select(-Math.sign(delta))
      }}>
      {projects.map((p, i) => {
        const diff = wrap(i - selected + Math.floor(count / 2), count) - Math.floor(count / 2)
        return <button key={p.id} data-id={p.id} data-index={i} aria-label={p.title} aria-pressed={selected === i}
          tabIndex={selected === i ? 0 : -1}
          onPointerUp={e => {
            // Mobile browsers can suppress the click immediately following a fling.
            if (e.pointerType !== 'touch' || swipe.current?.moved) return
            lastTap.current = performance.now()
            machine.current?.touch(i)
            if (!diff && !view) press('KeyA')
            else select(diff)
          }}
          onClick={e => {
            if (e.detail && (swipe.current?.moved || performance.now() - lastTap.current < 450)) return
            machine.current?.touch(i)
            if (!diff && !view) press('KeyA')
            else select(diff)
          }}
          style={{ '--offset': diff, '--plastic': settings.palette[i % settings.palette.length] } as React.CSSProperties}>
          {handheld && Math.abs(diff) <= 3 && <span className={styles.label} aria-hidden="true">
            {p.cover && <Image src={p.cover.src} overrideSrc={p.cover.src} alt="" unoptimized
              width={144} height={96} fetchPriority="low" draggable={false} />}
            <span>OOO–{folio(i)}</span>
          </span>}
          {status === 'flat' && Math.abs(diff) < 4 && <span className={styles.flatLabel}>{folio(i)} · {p.title}</span>}
        </button>
      })}
    </div>
    <span role="status" className={styles.status}>
      {status === 'flat' ? '2D view' :
        <span className="sr-only">{folio(loaded)} / {count} {project.title}</span>}
    </span>
  </main>

  return <>
    {blocked && <ConsoleLoader onContinue={status === 'failed' ? () => setModel('flat') : undefined} />}
    {consoleView}
  </>
}
