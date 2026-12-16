import { useEffect, useEffectEvent } from 'react'
import type { Action } from './roster'

const keys: Record<string, Action> = {
  ArrowLeft: 'Left', ArrowRight: 'Right', ArrowUp: 'Up', ArrowDown: 'Down',
  a: 'KeyA', b: 'KeyB', Escape: 'KeyB',
}

function readGamepad(pad: Gamepad): Action | undefined {
  const pressed = (button: number) => pad.buttons[button]?.pressed
  if (pressed(1)) return 'KeyB'
  if (pressed(0)) return 'KeyA'
  if (pressed(14)) return 'Left'
  if (pressed(15)) return 'Right'
  if (pressed(12)) return 'Up'
  if (pressed(13)) return 'Down'
  const [x, y] = pad.axes
  if (Math.abs(x) > .56 && Math.abs(x) >= Math.abs(y)) return x < 0 ? 'Left' : 'Right'
  if (Math.abs(y) > .56) return y < 0 ? 'Up' : 'Down'
}

export function useControls(onAction: (action: Action) => void, embedded: boolean) {
  const dispatch = useEffectEvent(onAction)
  useEffect(() => {
    let frame = 0, held: Action | undefined, repeatAt = 0, lastKey = 0

    function keyboard(e: KeyboardEvent) {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      const key = keys[e.key]
      if (!key) return
      e.preventDefault()
      if (e.repeat && (key.startsWith('Key') || e.timeStamp - lastKey < 135)) return
      lastKey = e.timeStamp
      dispatch(key)
    }
    function message(e: MessageEvent) {
      if (!embedded || e.origin !== location.origin || e.source !== parent) return
      if (e.data?.type === 'ooo:team' && Object.values(keys).includes(e.data.action)) dispatch(e.data.action)
    }
    function poll(now: number) {
      frame = 0
      if (document.hidden || !navigator.getGamepads) return
      const pads = Array.from(navigator.getGamepads()).filter(p => p?.connected)
      if (!pads.length) { held = undefined; return }
      const key = pads.map(p => p && readGamepad(p)).find(Boolean)
      if (key && (key !== held || (!key.startsWith('Key') && now >= repeatAt))) {
        dispatch(key)
        repeatAt = now + (held === key ? 210 : 420)
      }
      held = key || undefined
      frame = requestAnimationFrame(poll)
    }
    function start() {
      if (!frame) frame = requestAnimationFrame(poll)
    }
    start()
    window.addEventListener('gamepadconnected', start)
    document.addEventListener('visibilitychange', start)
    window.addEventListener('message', message)
    window.addEventListener('keydown', keyboard)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('gamepadconnected', start)
      document.removeEventListener('visibilitychange', start)
      window.removeEventListener('message', message)
      window.removeEventListener('keydown', keyboard)
    }
  }, [embedded])
}
