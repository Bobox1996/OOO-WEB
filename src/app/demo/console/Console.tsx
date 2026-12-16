'use client'

import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { getImageProps } from 'next/image'
import StudioLogo from '@/components/layout/StudioLogo'
import Image from '@/components/sections/PortfolioImage'
import { folio } from '@/lib/portfolio'
import { settings, wrap, type Key, type Project } from './settings'
import type { Machine } from './scene'
import styles from './console.module.css'

type View = 'Team' | 'App' | 'Project' | null
const { display, face } = settings
const displayBox = {
  left: (1 - display.width / face.width) * 50 + '%',
  top: ((face.height - display.height) / 2 - display.y) / face.height * 100 + '%',
  width: display.width / face.width * 100 + '%',
  height: display.height / face.height * 100 + '%',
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

const sizes = '(max-width: 700px) 85vw, 1000px'

// Keep the actual pages and authentication inside the display. Compact their
// repeated site navigation only in this embedded document.
function fitReader(frame: HTMLIFrameElement) {
  const doc = frame.contentDocument
  if (!doc) return
  const sheet = doc.createElement('style')
  sheet.textContent = `
    html { overscroll-behavior: contain }
    .portfolio .studio-head, .portfolio .back-link, .portfolio .site-foot { display: none }
    .portfolio .folio-page { padding-top: 12px }
    .portfolio .studio-intro { border: 0; padding-top: 2px; gap: 12px }
    @media (max-width: 480px) {
      .portfolio { --gutter: 12px; --type-display: 22px; --type-body: 14px }
    }
  `
  if (doc.location.pathname === '/app/login') sheet.textContent += `
    header { display: none }
    .mb-12 { margin-bottom: 12px; margin-top: 10px }
    h1.text-display { font-size: 22px }
    form > div { margin-bottom: 8px !important; padding-top: 0 !important }
    form input, form button[type=submit] { padding-block: 8px !important }
  `
  doc.head.appendChild(sheet)
}

function Screen({ project, photo, view, close, open, next }: {
  project: Project; photo: number; view: View; close: () => void; open: () => void; next: () => void
}) {
  const [failed, setFailed] = useState('')
  const url = project.images[photo]
  const title = project.title
  return <div className={styles.screen} style={displayBox} data-project={project.id}>
    <div className={styles.preview} hidden={!!view}>
      <button className={styles.photo} onClick={project.images.length > 1 ? next : open}
        aria-label={project.images.length > 1 ? 'Next image' : 'Open project'}>
        {url && url !== failed ? <Image key={url} src={url} priority fill
          sizes={sizes} alt={title}
          onError={() => setFailed(url)} /> : <span>Image unavailable</span>}
        {project.images.length > 1 && <span className={styles.photoIndex}>{folio(photo)} / {folio(project.images.length - 1)}　→</span>}
      </button>
      <button className={styles.info} onClick={open} aria-label={'Open ' + title}>
        <span className={styles.category}>{project.category}</span>
        <span className={styles.title} data-long={title.length > 33}>{title}</span>
        <span className={styles.description}>{project.description || 'No project description available.'}</span>
        <span className={styles.open} aria-hidden="true">↗</span>
      </button>
    </div>
    {view && <div className={styles.reader}>
      <button onClick={close} className={styles.exit}>← &nbsp; Back to cartridge</button>
      <iframe key={view} title={view} onLoad={e => fitReader(e.currentTarget)} src={view === 'Project' ? '/project/' + project.id : '/' + view.toLowerCase()} />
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
  const [status, setStatus] = useState<'loading' | 'ready' | 'flat'>('loading')
  const count = projects.length
  const project = projects[loaded]

  useEffect(() => {
    let alive = true
    const sound = makeClick()
    audio.current = sound
    try { if (localStorage.getItem('ooo-muted') === '1') queueMicrotask(() => setMuted(true)) } catch {}
    const host = stage.current!
    const fail = () => {
      if (!alive) return
      machine.current?.dispose()
      machine.current = null
      setLoaded(wrap(goal.current, count))
      setStatus('flat')
    }
    host.addEventListener('webglcontextlost', fail, true)
    import('./scene').then(async ({ createMachine }) => {
      if (!alive) return
      const scene = await createMachine(host, faceRef.current!, rail.current!, projects, index => {
        if (!alive || index !== wrap(goal.current, count)) return
        setLoaded(index)
        setPhoto(0)
      })
      if (!alive) return scene.dispose()
      machine.current = scene
      scene.select(goal.current)
      setStatus('ready')
    }).catch(error => { console.warn('Console model unavailable', error); fail() })
    return () => {
      alive = false
      host.removeEventListener('webglcontextlost', fail, true)
      machine.current?.dispose()
      machine.current = null
      sound.dispose()
    }
  }, [projects, count])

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

  function press(key: Key) {
    machine.current?.press(key)
    if (key === 'Body') return
    if (key === 'Up' || key === 'Down' || key === 'Crank') return select(key === 'Up' ? -1 : 1)
    click()
    if (key === 'Team' || key === 'App') setView(v => v === key ? null : key)
    if (key === 'KeyA') setView(v => v === 'Project' ? null : 'Project')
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

  const keyboard = useEffectEvent((e: KeyboardEvent) => {
    if (e.metaKey || e.altKey || e.ctrlKey) return
    const keys: Record<string, Key> = {
      ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right',
      a: 'KeyA', b: 'KeyB', Escape: 'KeyB',
    }
    const key = keys[e.key]
    if (!key) return
    e.preventDefault()
    const inRail = rail.current?.contains(e.target as Node)
    if (inRail && (key === 'Left' || key === 'Right')) select(key === 'Left' ? -1 : 1)
    else press(key)
    if (inRail) (rail.current?.children[wrap(goal.current, count)] as HTMLElement)?.focus({ preventScroll: true })
  })
  useEffect(() => {
    const handle = (event: KeyboardEvent) => keyboard(event)
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [])

  const upcoming = projects[selected].images[0]
  const pending = upcoming && loaded !== selected ?
    getImageProps({ src: upcoming, alt: '', fill: true, sizes }).props : null

  function keyButton(key: Key, label: string, text?: string) {
    return <button key={key} type="button" className={styles[key]} title={label} aria-label={label}
      aria-pressed={key === 'Team' || key === 'App' ? view === key : undefined}
      onClick={() => press(key)}>{text && <span>{text}</span>}</button>
  }

  return <main ref={stage} className={styles.stage} data-render={status} data-selected={selected}
    data-loaded={loaded} style={{ backgroundColor: settings.background }}
    onPointerDownCapture={() => { if (!muted) audio.current?.unlock() }}
    onWheel={e => {
      if (e.ctrlKey || e.metaKey || (e.target as HTMLElement).closest('iframe')) return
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
        select(dir)
      }
    }}
    >
    {pending && <link rel="preload" as="image" imageSrcSet={pending.srcSet} imageSizes={sizes} />}
    <h1 className="sr-only">Out Of Office Design — Project Console</h1>
    <div className={styles.face} ref={faceRef}>
      <div className={styles.shell} onClick={() => press('Body')} aria-hidden="true" />
      <Screen project={project} view={view} photo={photo} next={() => press('Right')}
        open={() => press('KeyA')} close={() => press('KeyB')} />
      <div className={styles.brand}><StudioLogo className={styles.logo} />
        <span>OUT OF<br/>OFFICE DESIGN</span>
      </div>
      {keyButton('Up', 'Previous cartridge')}
      {keyButton('Down', 'Next cartridge')}
      {keyButton('Left', 'Previous photo')}
      {keyButton('Right', 'Next photo')}
      {keyButton('KeyA', 'A · Open project', 'A')}
      {keyButton('KeyB', 'B · Back or previous image', 'B')}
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
    <div className={styles.rail} aria-label="Project cartridges" role="group" ref={rail}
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
            select(diff)
          }}
          onClick={e => {
            if (e.detail && (swipe.current?.moved || performance.now() - lastTap.current < 450)) return
            machine.current?.touch(i)
            select(diff)
          }}
          style={{ '--offset': diff, '--plastic': settings.palette[i % settings.palette.length] } as React.CSSProperties}>
          {status !== 'ready' && Math.abs(diff) < 4 && <span className={styles.flatLabel}>{folio(i)} · {p.title}</span>}
        </button>
      })}
    </div>
    <span role="status" className={styles.status}>
      {status === 'loading' ? 'Loading console…' : status === 'flat' ? '2D view' :
        <span className="sr-only">{folio(loaded)} / {count} {project.title}</span>}
    </span>
  </main>
}
