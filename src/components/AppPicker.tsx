'use client'

import { useEffect, useRef } from 'react'
import { publicApps } from '@/lib/public-apps'
import styles from './AppPicker.module.css'

// Tiny cartridge labels, so browsing never downloads a scene or starts WebGL.
function Label({ slug }: { slug: string }) {
  return (
    <svg viewBox="0 0 64 48" aria-hidden="true" shapeRendering="crispEdges">
      {slug === 'my-little-planet' ? <>
        <path fill="#242741" d="M0 0h64v48H0z" />
        <path fill="#ffeaa0" d="M9 9h2v2h2v2h-2v2H9v-2H7v-2h2zm45 21h2v2h2v2h-2v2h-2v-2h-2v-2h2zM47 5h2v2h-2zM12 36h2v2h-2zM22 5h1v1h-1zM42 42h1v1h-1z" />
        <path fill="#62b6fb" d="M26 10h12v2h4v3h3v4h2v12h-2v4h-3v3h-4v2H26v-2h-4v-3h-3v-4h-2V19h2v-4h3v-3h4z" />
        <path fill="#a9df76" d="M26 10h12v2h-6v3h-5v3h3v4h6v4h-4v4h-4v-4h-6v-4h-5v-3h2v-4h3v-3h4zm15 6h4v3h2v8h-4v-4h-4v-4h2zM26 34h9v2h4v2h-1v2H26v-2h-4v-2h4z" />
        <path fill="#faf3dc" d="M10 29h4v2h-2v1h8v-2h7v-2h6v-2h6v-2h5v-2h5v-2h3v-2h-2v-2h5v5h-3v2h-3v2h-5v2h-5v2h-6v2h-6v2h-7v2H9v-4h1z" />
      </> : slug === 'mountain-cabin' ? <>
        <path fill="#a8cce4" d="M0 0h64v48H0z" />
        <path fill="#ff9357" d="M44 5h8v2h2v8h-2v2h-8v-2h-2V7h2z" />
        <path fill="#f7f5e9" d="M0 27h5v-4h4v-4h4v-4h4v-4h4V7h5v4h4v4h4v4h4v4h4v4h5v-4h4v-4h5v4h4v4h4v21H0z" />
        <path fill="#6185a5" d="M0 27h5v-4h4v-4h4v3h4v-4h4v-4h4v3h3v4h4v-3h2v1h4v4h4v4h5v-4h4v4h5v-4h4v4h4v9H48v-3H27v-2H12v3H0z" />
        <path fill="#2a4246" d="M7 39V28h-3v-3h3v-4h2v-4h2v4h2v4h2v3h-3v11zm46 2V31h-3v-3h3v-5h3v5h3v3h-2v10zM18 39v-9h4v-4h4v-4h13v4h4v4h4v9z" />
        <path fill="#d56b39" d="M21 39v-7h3v-4h4v-3h3v3h3v4h2v7z" />
        <path fill="#ffe998" d="M26 31h5v5h-5zm13 1h4v4h-4z" />
      </> : slug === 'ooo-viewer' ? <>
        <path fill="#d9dde0" d="M0 0h64v48H0z" />
        <path fill="#aeb3b8" d="M17 39h30v2H17z" />
        <path fill="#fff" d="M14 14h10v2h-8v8h-2zm36 20H40v-2h8v-8h2z" />
        <path fill="#32383e" d="m32 6 16 8v16l-16 9-16-9V14z" />
        <path fill="#fffefa" d="m32 8 13 7-13 7-13-7z" />
        <path fill="#9ba6b5" d="m18 17 13 7v12l-13-7z" />
        <path fill="#596575" d="m46 17-13 7v12l13-7z" />
        <path fill="#ff6b32" d="M29 18h6v6h-6z" />
      </> : <>
        <path fill="#f4b952" d="M0 0h64v48H0z" />
        <path stroke="#343129" strokeWidth="1" fill="none" d="M8 12h48M8 24h48M8 36h48M14 6v36M26 6v36M38 6v36M50 6v36" />
        <path fill="#fff2c7" d="M15 13h10v10H15zM27 25h10v10H27zM39 13h10v10H39z" />
        {[12, 24, 36].map(y => [14, 26, 38, 50].map(x =>
          <rect key={x + '-' + y} x={x - 2} y={y - 2} width="4" height="4" fill="#29251e" />
        ))}
      </>}
    </svg>
  )
}

export default function AppPicker({ selected, onSelect }: {
  selected?: number
  onSelect?: (index: number) => void
}) {
  const picker = useRef<HTMLElement>(null)
  useEffect(() => {
    const active = picker.current?.querySelector<HTMLAnchorElement>('[data-active=true]')
    if (!active) return
    const opener = document.activeElement
    active.focus({ preventScroll: true })
    return () => {
      if (document.activeElement === document.body && opener instanceof HTMLElement) {
        opener.focus({ preventScroll: true })
      }
    }
  }, [])

  useEffect(() => {
    if (selected === undefined) return
    const active = picker.current?.children[selected]
    active?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    if (picker.current?.contains(document.activeElement) && active instanceof HTMLElement) {
      active.focus({ preventScroll: true })
    }
  }, [selected])

  return (
    <nav ref={picker} className={styles.picker} aria-label="Studio apps" data-console={selected !== undefined}>
      {publicApps.map((app, index) => (
        <a key={app.slug} href={app.href} data-active={selected === index}
          onFocus={() => onSelect?.(index)}
          onPointerEnter={event => { if (event.pointerType === 'mouse') onSelect?.(index) }}>
          <Label slug={app.slug} />
          <span className={styles.caption}>
            <span className={styles.title}>{app.title}</span>
            <span className={styles.version}>v{app.version} <span aria-hidden="true">↗</span></span>
          </span>
        </a>
      ))}
    </nav>
  )
}
