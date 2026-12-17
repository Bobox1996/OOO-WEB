'use client'

import { useEffect, useEffectEvent } from 'react'

/** The reader already fills the viewport. Hide browser chrome too when the
 * initiating click/key allows it. Only unwind fullscreen that we started. */
export function useReaderFullscreen(active: boolean, onExit?: () => void) {
  const exit = useEffectEvent(() => onExit?.())
  useEffect(() => {
    if (!active || window !== window.top || document.fullscreenElement ||
      !document.fullscreenEnabled || !navigator.userActivation?.isActive) return

    const root = document.documentElement
    let disposed = false
    const leave = () => {
      if (document.fullscreenElement === root) void document.exitFullscreen().catch(() => {})
    }
    const changed = () => {
      if (!document.fullscreenElement) exit()
    }
    root.requestFullscreen().then(() => {
      if (disposed) leave()
      else document.addEventListener('fullscreenchange', changed)
    }).catch(() => { /* Inline full-window layout also works without permission. */ })
    return () => {
      disposed = true
      document.removeEventListener('fullscreenchange', changed)
      leave()
    }
  }, [active])
}
