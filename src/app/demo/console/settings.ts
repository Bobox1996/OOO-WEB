export type Cover = { src: string; placeholder?: `data:image/${string}` }
export const modelMedia = '(min-width: 701px) and (min-height: 541px), (min-width: 1025px)'

export type Project = {
  id: string
  title: string
  category: string
  description: string
  images: string[]
  cover?: Cover
}

export type Key = 'Team' | 'App' | 'KeyA' | 'KeyB' | 'Up' | 'Down' | 'Left' | 'Right' | 'Body' | 'Crank'

// Swipe the content in the opposite direction to the next D-pad step.
export function previewSwipe(dx: number, dy: number): Key | null {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 36) return null
  if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? 'Right' : 'Left'
  return dy < 0 ? 'Down' : 'Up'
}

export const settings = {
  background: '#eeedea',
  camera: { distance: 42, pitch: .141, yaw: -.208, roll: .023 },
  light: { key: 1.8, fill: .65, studio: .96 },
  face: { width: 7.6, height: 6.7, z: .405 },
  display: { width: 6.9, height: 4.045, y: .97 },
  slot: { x: 3.018, y: 1.915, clearance: 5.04 },
  palette: ['#ff5729', '#21cba1', '#618eff', '#fbb51c', '#b68fe7', '#52c5dd', '#ff829a'],
  rail: { spacing: 1.29, selectedScale: 1.105, width: 2.25, height: 1.65 },
  timing: { eject: 190, return: 145, align: 210, insert: 195, snap: 115, crank: 145, team: 420 },
  pixelRatio: { phone: 2, desktop: 1.75 },
}

export const wrap = (position: number, length: number) => (position % length + length) % length

export function layout(width: number, height: number, focus = 0) {
  const portrait = height >= width * 1.04
  const mix = (from: number, to: number) => from + (to - from) * focus
  const unit = portrait ? Math.min(width / 9.08, height * .093) : Math.min(height * .12, width / 13.95)
  // Face the LCD head-on for Team. The rotating grip projects up to 5.08
  // units right of centre, so shift left only when centring would crop it.
  const teamUnit = Math.min(width / 9.08, height / 7.08)
  const teamX = Math.min(width / 2, width - 5.16 * teamUnit)
  const card = portrait ? Math.min(width * .42, height * .25) : Math.min(height * .272, width * .192)
  const spacing = portrait ? card * 1.2 : card * settings.rail.height / settings.rail.width * settings.rail.spacing
  const y = height * (portrait ? .36 : .486)
  // Centre the phone rail in the space below the housing, including on short screens.
  const housingBottom = y + settings.face.height * unit / 2
  return {
    portrait, focus, card, spacing, unit: mix(unit, teamUnit),
    x: mix(width * (portrait ? .437 : .344), teamX),
    y: mix(y, height / 2),
    railX: portrait ? width * .5 : mix(width * .835, width + card * .72),
    railY: portrait ? mix((housingBottom + height) / 2, height + card * .56) : height * .5,
  }
}

export type Layout = ReturnType<typeof layout>
export function cardPosition(l: Layout, delta: number) {
  const active = Math.max(0, 1 - Math.abs(delta))
  return {
    x: l.railX + (l.portrait ? delta * l.spacing : -active * l.card * .085),
    y: l.railY + (l.portrait ? -active * l.card * .037 : delta * l.spacing),
    size: l.card * (1 + active * (settings.rail.selectedScale - 1)),
  }
}
