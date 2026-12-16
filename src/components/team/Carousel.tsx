import Image from 'next/image'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { costume, distance, mod, names, orbit, type Look, type Member } from './roster'
import styles from './team.module.css'

function Hanger() {
  return <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M12.8 9.6a3.2 3.2 0 1 1 4.5 2.9c-1 .5-1.3 1-1.3 2v1.2L3.9 22a1.6 1.6 0 0 0 .7 3h22.8a1.6 1.6 0 0 0 .7-3L16 15.7" />
  </svg>
}

function Doll({ model, look }: { model: number; look: Look }) {
  // Fixed camera and matching crop boundaries in art/team/studio.py.
  return <span className={styles.doll} aria-hidden="true">
    <Image src={`/team/look-${look[1]}-${look[2]}.webp`} unoptimized alt="" width={600} height={864} loading="eager" draggable={false} />
    <Image src={`/team/face-${model}-${look[0]}.webp`} unoptimized alt="" width={600} height={672} loading="eager" draggable={false} />
  </span>
}

export function Carousel({ members, cursor, looks, change, dress, draft, profile }: {
  members: Member[]; cursor: number; looks: Record<string, Look>
  change: (delta: number) => void; dress: () => void; draft: Look | null; profile: () => void
}) {
  const count = members.length
  const selected = mod(cursor, count)
  const pivot = useRef(cursor)
  const [position, setPosition] = useState(cursor)
  const swipe = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const wheel = useRef(-Infinity)
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const start = performance.now(), origin = pivot.current
    let id = requestAnimationFrame(move)
    function move(now: number) {
      const t = reduced.matches ? 1 : Math.min(1, Math.max(0, (now - start) / 510))
      pivot.current = cursor + (origin - cursor) * (1 - t) ** 3
      setPosition(pivot.current)
      if (t < 1) id = requestAnimationFrame(move)
    }
    return () => cancelAnimationFrame(id)
  }, [cursor])

  return <section className={styles.orbit} aria-label="Team members" aria-roledescription="carousel"
    onPointerDown={e => {
      if (!e.isPrimary || e.button || draft) return
      swipe.current = { x: e.clientX, y: e.clientY, moved: false }
    }}
    onPointerMove={e => {
      const start = swipe.current
      if (!start || !e.buttons || !e.isPrimary || draft) return
      const dx = e.clientX - start.x
      if (Math.abs(dx) < (start.moved ? 90 : 28) || Math.abs(dx) < Math.abs(e.clientY - start.y)) return
      e.currentTarget.setPointerCapture(e.pointerId)
      swipe.current = { x: e.clientX, y: e.clientY, moved: true }
      change(-Math.sign(dx))
    }}
    onPointerCancel={() => { swipe.current = null }}
    onClickCapture={e => {
      if (e.detail && swipe.current?.moved) e.stopPropagation()
      swipe.current = null
    }}
    onWheel={e => {
      if (draft || e.ctrlKey || e.metaKey) return
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
      if (!delta || e.timeStamp - wheel.current < 275) return
      change(Math.sign(delta))
      wheel.current = e.timeStamp
    }}>
    <div className={styles.track} aria-hidden="true" />
    {members.map((m, i) => {
      const active = i === selected
      const { x, depth, size, opacity } = orbit(i, draft ? cursor : position, count)
      const { initial, model } = costume(m.id)
      const look = (active && draft) || looks[m.id] || initial
      const pose = {
        '--x': x.toFixed(5), '--depth': depth.toFixed(5), '--size': size.toFixed(5),
        '--rise': Math.sqrt(depth).toFixed(5), '--alpha': opacity.toFixed(4), zIndex: Math.round((1-depth) * 100),
      } as CSSProperties
      return <button type="button" key={m.id} className={styles.actor} style={pose}
        data-active={active} aria-current={active ? 'true' : undefined}
        aria-label={(active ? 'Profile of ' : 'Select ') + names(m)[0]} disabled={!!draft}
        onClick={() => active ? profile() : change(distance(i, cursor, count))}>
        <Doll model={model} look={look} />
      </button>
    })}
    {!draft && <button className={styles.dress} aria-label="Dress up" onClick={dress}>
      <span><Hanger /></span>DRESS UP
    </button>}
  </section>
}
