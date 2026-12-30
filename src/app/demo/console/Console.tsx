'use client'

import { useEffect, useEffectEvent, useRef, useState } from 'react'
import Image from 'next/image'
<<<<<<< HEAD
import AppPicker from '@/components/AppPicker'
import { publicApps } from '@/lib/public-apps'
=======
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
>>>>>>> b7d3879a0d2bcddb3b68ef2948a717e7837f30c6
import StudioLogo from '@/components/layout/StudioLogo'
import { useReaderFullscreen } from '@/hooks/useReaderFullscreen'
import { folio, projectHref, projectTitle } from '@/lib/portfolio'
import { previewSwipe, settings, wrap, type Cover, type Key, type Project } from './settings'
import type { Machine } from './scene'
import ConsoleLoader from './ConsoleLoader'
import styles from './console.module.css'

type View = 'Team' | 'Profile' | 'App' | null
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
const sizes = '(max-aspect-ratio: 25/26) min(74vw, 62vh), min(48vw, 80vh)'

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

<<<<<<< HEAD
function Screen({ project, photo, view, close, open, next, onPhotoReady, handheld, navigate, appIndex, selectApp }: {
  appIndex: number; selectApp: (index: number) => void
  handheld: boolean; navigate: (key: Key) => void
=======
function Screen({ project, href, photo, view, close, onOpen, next, onPhotoReady, navigate }: {
  navigate: (key: Key) => void
>>>>>>> b7d3879a0d2bcddb3b68ef2948a717e7837f30c6
  onPhotoReady: () => void
  project: Project; href: string; photo: number; view: View; close: () => void; onOpen: () => void; next: () => void
}) {
  const url = project.images[photo]
  const title = project.title
  const reader = view === 'Profile' ? 'Team' : view
  const expanded = view === 'Profile'
  const gesture = useRef<{ x: number; y: number; time: number; handled: boolean } | null>(null)
  return <div className={styles.screen} style={expanded ? undefined : displayBox} data-project={project.id}>
    <div className={styles.preview} hidden={!!view}
      onPointerDown={e => {
        gesture.current = e.pointerType === 'touch' && e.isPrimary
          ? { x: e.clientX, y: e.clientY, time: e.timeStamp, handled: false } : null
      }}
      onPointerCancel={() => { gesture.current = null }}
      onPointerUp={e => {
        const start = gesture.current
        if (!start || !e.isPrimary) return
        const key = previewSwipe(e.clientX - start.x, e.clientY - start.y)
        // A fast swipe can suppress the next native click. Handle a brief tap
        // here and ignore its follow-up click, leaving long-press menus intact.
        if (!key && e.timeStamp - start.time > 450) return
        start.handled = true
        if (key) navigate(key)
        else (e.target as Element).closest<HTMLElement>('a, button')?.click()
      }}
      onClickCapture={e => {
        if (e.detail && gesture.current?.handled) {
          e.preventDefault()
          e.stopPropagation()
        }
      }}>
      <div className={styles.photo}>
        <Link className={styles.cover} href={href} prefetch={false} scroll={false} onNavigate={onOpen} aria-label="Open project">
          {url ? <Photo key={url} url={url} title={title} cover={photo === 0 ? project.cover : undefined}
            onReady={onPhotoReady} /> : <span>Image unavailable</span>}
        </Link>
        {project.images.length > 1 && <button className={styles.photoIndex} onClick={next} aria-label="Next image">
          {folio(photo)} / {folio(project.images.length - 1)}　→
        </button>}
      </div>
      <Link className={styles.info} href={href} prefetch={false} scroll={false} onNavigate={onOpen} aria-label={'Access ' + title}>
        <span className={styles.category}>{project.category}</span>
        <span className={styles.title} data-long={title.length > 33}>{title}</span>
        <span className={styles.description}>{project.description || 'No project description available.'}</span>
        <span className={styles.access}>Access <span aria-hidden="true">↗</span></span>
      </Link>
    </div>
    {reader && <div className={styles.reader}>
      {view !== 'Profile' && <div className={styles.exit}>
        <button onClick={close} aria-label="Back to cartridge">← &nbsp; Back to cartridge</button>
        {view === 'Team' && <a href="/team">Full screen ↗</a>}
<<<<<<< HEAD
        {view === 'App' && <a href="/app">Studio Apps ↗</a>}
        {view === 'Project' && <span><kbd>B</kbd> / <kbd>Esc</kbd></span>}
      </div>}
      {reader === 'App' ? (
        <AppPicker selected={appIndex} onSelect={selectApp} />
      ) : (
        <iframe key={reader} title={reader}
          style={preview ? { background: 'center / contain no-repeat url("' + preview + '")' } : undefined}
          onLoad={e => { if (reader === 'Project') e.currentTarget.focus() }}
          src={reader === 'Project' ? '/project/' + project.id + '?console=1' : '/team?console=1'} />
      )}
=======
      </div>}
      <iframe key={reader} title={reader}
        onLoad={e => {
          if (reader === 'App') fitApp(e.currentTarget)
        }}
        src={reader === 'Team' ? '/team?console=1' : '/app'} />
>>>>>>> b7d3879a0d2bcddb3b68ef2948a717e7837f30c6
    </div>}
  </div>
}

export default function Console({ projects }: { projects: Project[] }) {
  const router = useRouter()
  const pathname = usePathname()
  const readingProject = pathname.startsWith('/project/')
  const stage = useRef<HTMLElement>(null)
  const faceRef = useRef<HTMLDivElement>(null)
  const rail = useRef<HTMLDivElement>(null)
  const machine = useRef<Machine | null>(null)
  const audio = useRef<ReturnType<typeof makeClick> | null>(null)
  const goal = useRef(0)
  const [selected, setSelected] = useState(0)
  const [loaded, setLoaded] = useState(0)
  const [photo, setPhoto] = useState(0)
  const [appIndex, setAppIndex] = useState(0)
  const [view, setView] = useState<View>(null)
  const [muted, setMuted] = useState(false)
  const [model, setModel] = useState<'loading' | 'ready' | 'failed' | 'flat'>('loading')
  // An embedded preview is already usable while the full cover is in flight.
  const [photoReady, setPhotoReady] = useState(!projects[0].images[0] || !!projects[0].cover?.placeholder)
  const status = model === 'ready' && !photoReady ? 'loading' : model
  const blocked = status === 'loading' || status === 'failed'
  const enable3D = model === 'loading' || model === 'ready'
  const count = projects.length
  const team = view === 'Team' || view === 'Profile'
<<<<<<< HEAD
  const apps = view === 'App'
  const hideCartridges = team || apps
  const expanded = view === 'Project' || view === 'Profile'
  const project = projects[view === 'Project' ? selected : loaded]
=======
  const expanded = view === 'Profile'
  const project = projects[loaded]
>>>>>>> b7d3879a0d2bcddb3b68ef2948a717e7837f30c6
  useReaderFullscreen(expanded, () => press('KeyB'))

  // The parallel route keeps the console page and its original tab title mounted.
  useEffect(() => {
    if (!readingProject) return
    const current = projects.find(item => projectHref(item.id) === pathname)
    if (!current) return
    const previous = document.title
    document.title = projectTitle(current.title)
    return () => { document.title = previous }
  }, [pathname, projects, readingProject])

  useEffect(() => {
    machine.current?.setTeamMode(hideCartridges)
  }, [hideCartridges])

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
    if (!team) return
    const message = (event: MessageEvent) => {
      if (event.origin !== location.origin || event.source !== faceRef.current?.querySelector('iframe')?.contentWindow) return
      const type = event.data?.type
      if (type === 'ooo:team-profile') setView(event.data.open ? 'Profile' : 'Team')
      if (type === 'ooo:team-exit') setView(null)
    }
    window.addEventListener('message', message)
    return () => window.removeEventListener('message', message)
  }, [team])

  function press(key: Key, direction = 1) {
    machine.current?.press(key)
    if (key === 'Body') return
    if (apps && key !== 'Team' && key !== 'App') {
      click()
      if (key === 'KeyB') return setView(null)
      if (key === 'KeyA') return window.location.assign(publicApps[appIndex].href)
      if (key === 'Crank') machine.current?.turn(direction)
      const step = key === 'Crank' ? direction : key === 'Up' || key === 'Left' ? -1 : 1
      setAppIndex(index => wrap(index + step, publicApps.length))
      return
    }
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
    if (key === 'KeyA') {
      setView(null)
      router.push(projectHref(projects[wrap(goal.current, count)].id), { scroll: false })
    }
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

  const aHold = useAdminHold(view, blocked || readingProject)
  const aTap = useRef(false)
  const aLabel = apps ? 'A · Open app' : view === 'Team' ? 'A · Dress up or save' : 'A · Open project'
  const keyboard = useEffectEvent((e: KeyboardEvent) => {
    // The console stays mounted behind the project dialog.
    if (readingProject) return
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
    if (!key) return
    if (e.repeat && (key === 'KeyB' || key === 'KeyA')) return
    e.preventDefault()
    const inRail = rail.current?.contains(e.target as Node)
    if (key === 'KeyA' && !expanded) aHold.start('keyboard')
    else if (!hideCartridges && inRail && (key === 'Left' || key === 'Right')) select(key === 'Left' ? -1 : 1)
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
  const projectUrl = projectHref(projects[selected].id)

  const crankDrag = useRef<{ y: number; moved: boolean } | null>(null)
  function keyButton(key: Key, label: string, text?: string) {
    return <button key={key} type="button" className={styles[key]} title={label} aria-label={label}
      aria-pressed={key === 'Team' || key === 'App' ? view === key : undefined}
      onPointerDown={e => {
        if (key !== 'Crank' || !hideCartridges) return
        e.currentTarget.setPointerCapture(e.pointerId)
        crankDrag.current = { y: e.clientY, moved: false }
      }}
      onPointerMove={e => {
        const start = crankDrag.current
        if (key !== 'Crank' || !start || !hideCartridges || !e.buttons) return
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

<<<<<<< HEAD
  const consoleView = <main inert={blocked} ref={stage}
    className={handheld && !expanded ? styles.stage + ' ' + styles.handheld : styles.stage}
    data-render={status} data-selected={selected} data-team={hideCartridges} data-expanded={expanded}
=======
  const consoleView = <main inert={blocked} ref={stage} className={styles.stage}
    data-render={status} data-selected={selected} data-team={team} data-expanded={expanded}
>>>>>>> b7d3879a0d2bcddb3b68ef2948a717e7837f30c6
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
        if (hideCartridges) press('Crank', dir)
        else select(dir)
      }
    }}
    >
    {upcoming && selected !== loaded && <link rel="preload" as="image" href={upcoming} fetchPriority="high" />}
    <h1 className="sr-only">Out Of Office Design — Project Console</h1>
    <div className={styles.face} ref={faceRef}>
      <div className={styles.shell} onClick={() => press('Body')} aria-hidden="true" />
<<<<<<< HEAD
      <Screen project={project} view={view} photo={photo} next={() => press('Right')} handheld={handheld} navigate={press}
        appIndex={appIndex} selectApp={setAppIndex}
=======
      <Screen project={project} href={projectUrl} view={view} photo={photo}
        next={() => press('Right')} navigate={press}
>>>>>>> b7d3879a0d2bcddb3b68ef2948a717e7837f30c6
        onPhotoReady={() => setPhotoReady(true)}
        onOpen={click} close={() => { click(); setView(null) }} />
      <div className={styles.brand}><StudioLogo className={styles.logo} />
        <span>OUT OF<br/>OFFICE DESIGN</span>
      </div>
      {keyButton('Up', apps ? 'Previous app' : view === 'Team' ? 'Studio introduction' : 'Previous cartridge')}
      {keyButton('Down', apps ? 'Next app' : view === 'Team' ? 'Member profile' : 'Next cartridge')}
      {keyButton('Left', apps ? 'Previous app' : view === 'Team' ? 'Previous member' : 'Previous photo')}
      {keyButton('Right', apps ? 'Next app' : view === 'Team' ? 'Next member' : 'Next photo')}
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
      {keyButton('KeyB', apps ? 'B · Back to works' : view === 'Team' ? 'B · Cancel or back' : 'B · Back or previous image', 'B')}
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
    <div className={styles.rail} aria-label="Project cartridges" role="group" ref={rail} inert={hideCartridges || expanded}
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
          {status === 'flat' && Math.abs(diff) < 4 && <span className={styles.flatLabel}>{folio(i)} · {p.title}</span>}
        </button>
      })}
    </div>
    <span role="status" className={styles.status}>
      {apps ? <span className="sr-only">{publicApps[appIndex].title}</span> : status === 'flat' ? '2D view' :
        <span className="sr-only">{folio(loaded)} / {count} {project.title}</span>}
    </span>
  </main>

  return <>
    {blocked && <ConsoleLoader onContinue={status === 'failed' ? () => setModel('flat') : undefined} />}
    {consoleView}
  </>
}
