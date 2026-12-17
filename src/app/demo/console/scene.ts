import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { canvasFonts } from '@/lib/fonts'
import { screenSurface } from '@/components/sumiyoshi/screenSurface'
import { aluminium, batch, cartridge, disposeModels, shadow, studio } from './surfaces'
import { cardPosition, layout, settings, wrap, type Key, type Project } from './settings'

export type Machine = Awaited<ReturnType<typeof createMachine>>
const { camera: pose, face, slot, timing } = settings
const smooth = (v: number) => v * v * (3 - 2 * v)
const lerp = T.MathUtils.lerp

export async function createMachine(host: HTMLElement, panel: HTMLElement, rail: HTMLElement,
  projects: Project[], onInsert: (index: number) => void, onReady: () => void) {
  const loader = new GLTFLoader()
  const fonts = canvasFonts()
  const labels = projects.map(({ title, category }) => title + category).join('')
  const [consoleFile, cardFile] = await Promise.all([
    loader.loadAsync('/console/models/console.glb'),
    loader.loadAsync('/console/models/cartridge.glb'),
    // Canvas labels are baked once, so wait for the same type used by the screen.
    document.fonts.load('440 40px ' + fonts.title, 'OOO 01' + labels).catch(() => []),
    document.fonts.load('29px ' + fonts.body, 'OOO 01' + labels).catch(() => []),
  ])
  const body = consoleFile.scene.getObjectByName('Console')!
  const template = cardFile.scene.getObjectByName('Cartridge')!
  batch(body)
  aluminium(body)
  batch(template)
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
  renderer.domElement.setAttribute('aria-hidden','true')
  const scene = new T.Scene()
  const environment = studio(scene)
  const camera = new T.PerspectiveCamera(12,1,18,75)
  camera.position.z = pose.distance
  const origin = new T.Mesh(new T.PlaneGeometry(face.width, face.height))
  origin.visible = false
  origin.position.z = face.z
  body.add(origin, shadow(face.width,face.height,-.355,27))
  const surface = screenSurface(origin, camera)
  surface.attach(panel)
  scene.add(body)
  const crank = body.getObjectByName('Crank')!
  const grip = body.getObjectByName('Grip')!
  const rocker = body.getObjectByName('Rocker')!
  const keys = ['Team', 'App', 'KeyA', 'KeyB'].map(name => {
    const part = body.getObjectByName(name)!
    return { part, name, z: part.position.z }
  })
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const count = projects.length
  const cards = new Map<number,T.Object3D>()
  let revealed = false
  const railShadow = shadow(2.23,1.65,-.112,33)
  railShadow.name = 'RailShadow'
  const active = new T.Group()
  body.add(active)
  let width = 0, height = 0, l = layout(0,0)
  let frame = 0, last = 0, closed = false
  let zoom = 0, zoomGoal = 0
  let target = 0, scroll = 0, spin = 0, spinGoal = 0
  let pressed: Key | null = null, pressedAt = -1000
  let touched = -1, touchedAt = -1000
  let physical = 0, displayed = 0
  let phase: 'idle' | 'eject' | 'return' | 'align' | 'insert' = 'idle'
  let started = 0

  function invalidate() {
    if (!frame && !closed) frame = requestAnimationFrame(draw)
  }

  function getCard(index: number) {
    if (!cards.has(index)) {
      const model = cartridge(template, projects[index], index, fonts, invalidate)
      model.visible = false
      model.add(railShadow.clone())
      cards.set(index, model)
      scene.add(model)
    }
    return cards.get(index)!
  }

  function install(index: number) {
    physical = index
    const card = getCard(index).clone()
    card.remove(card.getObjectByName('RailShadow')!)
    card.position.set(0,0,0)
    card.rotation.set(0,0,0)
    card.scale.setScalar(1)
    card.visible = true
    active.clear().add(card)
  }

  function frameConsole() {
    l = layout(width, height, smooth(zoom))
    camera.fov = 2 * Math.atan(height / (2 * l.unit * pose.distance)) * 180 / Math.PI
    camera.setViewOffset(width,height,width/2-l.x,height/2-l.y,width,height)
  }

  function resize() {
    width = host.clientWidth
    height = host.clientHeight
    if (!width || !height) return
    frameConsole()
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,
      l.portrait ? settings.pixelRatio.phone : settings.pixelRatio.desktop))
    renderer.setSize(width,height)
    invalidate()
  }

  function positionRail(time: number) {
    cards.forEach(card => { card.visible = false })
    if (l.focus === 1) return
    const limit = Math.ceil((l.portrait ? width : height) / l.spacing / 2)
    const centre = Math.round(scroll)
    const used = new Set<number>()
    const bounds = rail.getBoundingClientRect()
    for (let k = 0; k <= 2 * limit; k++) {
      const j = centre + (k % 2 ? -(k+1)/2 : k/2)
      const delta = j - scroll
      const index = wrap(j, count)
      if (used.has(index)) continue
      used.add(index)
      const model = getCard(index)
      const pos = cardPosition(l,delta)
      model.visible = true
      const depth = -1
      const planeScale = 1 - depth / pose.distance
      model.position.set((pos.x - l.x) / l.unit * planeScale, (l.y - pos.y) / l.unit * planeScale,depth)
      model.scale.setScalar(planeScale * pos.size / (settings.rail.width * l.unit))
      const tilt = index === touched && !motion.matches ? bounce(time - touchedAt) : 0
      model.rotation.set(.128 + .11 * tilt, (l.portrait ? -.16 : -.064) - tilt*.24,
        -.021 + .016 * Math.cos(index*12.78) + .046 * tilt)
      const button = rail.children[index] as HTMLElement
      button.hidden = false
      button.style.left = (pos.x - bounds.left) + 'px'
      button.style.top = (pos.y - bounds.top) + 'px'
      button.style.width = pos.size + 'px'
    }
    for (let i = 0; i < count; i++) if (!used.has(i)) (rail.children[i] as HTMLElement).hidden = true
  }

  function latch() {
    phase = 'idle'
    if (physical === wrap(target,count) && displayed !== physical) {
      displayed = physical
      onInsert(displayed)
    }
  }

  // Only one cartridge occupies the slot. Resolve the incoming ID after ejection,
  // and never commit a superseded insertion to the screen.
  function transport(time: number) {
    const wanted = wrap(target,count)
    if (motion.matches || l.focus === 1) {
      if (physical !== wanted) install(wanted)
      latch()
    } else if (phase === 'idle' && physical !== wanted) {
      phase = 'eject'
      started = time
    }
    const out = new T.Vector3(slot.clearance,slot.y,0)
    const inside = new T.Vector3(slot.x,slot.y,0)
    let travel = 0, lifted = 0
    if (phase !== 'idle') {
      const t = Math.min(1,(time - started)/timing[phase])
      if (phase === 'eject') {
        travel = 1 - (1-t)**3
        if (t === 1) { phase = 'return'; started = time }
      } else if (phase === 'return') {
        travel = 1
        lifted = smooth(t)
        if (t === 1) { install(wanted); phase = 'align'; started = time }
      } else if (phase === 'align') {
        if (physical !== wanted) install(wanted)
        travel = 1
        lifted = 1 - smooth(t)
        if (t === 1) { phase = 'insert'; started = time }
      } else {
        travel = 1 - smooth(t)
        if (t === 1) latch()
      }
    }
    // Retract the cartridge even if Team interrupts a swap. Once hidden,
    // the transport can latch the latest selection without moving the body.
    travel *= 1 - l.focus
    lifted *= 1 - l.focus
    // Make room to pull the card clear, even in a narrow phone viewport.
    const scale = l.portrait ? lerp(1, Math.min(1, width / (10.7*l.unit)), travel) : 1
    body.scale.setScalar(scale)
    body.position.x = l.portrait ? Math.min(0, (width - l.x) / l.unit - 6.45*scale) * travel : 0
    active.position.copy(inside).lerp(out, travel)
    active.position.x -= .5 * l.focus
    active.visible = l.focus < 1
    active.rotation.set(0,0,0)
    active.scale.setScalar(1)
    if (lifted) {
      const rack = getCard(physical)
      const dest = body.worldToLocal(rack.position.clone())
      const rotation = body.quaternion.clone().invert().multiply(rack.quaternion)
      active.position.lerp(dest, lifted)
      active.position.z += 1.4*Math.sin(lifted*Math.PI)
      active.quaternion.slerp(rotation, lifted)
      active.rotateZ(.13*Math.sin(lifted*Math.PI))
      active.scale.setScalar(lerp(1, rack.scale.x / scale, lifted))
      if (lifted === 1) active.visible = false
    }
    const inserted = phase === 'idle' ? String(physical) : ''
    if (host.dataset.inserted !== inserted) host.dataset.inserted = inserted
    if (host.dataset.motion !== phase) host.dataset.motion = phase
  }

  function bounce(elapsed: number) {
    return elapsed < 500 ? Math.sin(elapsed / 56) * Math.exp(-elapsed / 166) * 1.6 : 0
  }

  function draw(now: number) {
    frame = 0
    if (closed || !width || !height) return
    const dt = T.MathUtils.clamp(now - last, 0, 65)
    last = now
    if (zoom !== zoomGoal) {
      const step = (zoomGoal ? dt : -dt) / timing.team
      zoom = motion.matches ? zoomGoal : T.MathUtils.clamp(zoom + step, 0, 1)
      frameConsole()
    }
    const damp = (from: number,to: number,tau: number) => motion.matches || Math.abs(to-from) < .001 ?
      to : lerp(from,to,1 - Math.exp(-dt/tau))
    scroll = damp(scroll,target,timing.snap)
    spin = damp(spin,spinGoal,timing.crank)
    crank.rotation.x = -.34 + spin
    grip.rotation.x = -crank.rotation.x
    const elapsed = now - pressedAt
    const touch = motion.matches ? 0 : bounce(elapsed)
    const push = Math.max(0,1 - elapsed/165)
    const tilt = 1 - l.focus
    body.rotation.set((pose.pitch + (pressed === 'Body' ? .054*touch : 0)) * tilt,
      (pose.yaw + (pressed === 'Body' ? .093*touch : 0)) * tilt,pose.roll * tilt)
    rocker.rotation.x = pressed === 'Up' ? -push*.122 : pressed === 'Down' ? push*.122 : 0
    rocker.rotation.y = pressed === 'Left' ? -push*.122 : pressed === 'Right' ? push*.122 : 0
    for (const { part, name, z } of keys) part.position.z = z - (pressed === name ? push*.067 : 0)
    positionRail(now)
    transport(now)
    surface.place(width,height)
    renderer.render(scene,camera)
    // The screen gates the first photo. Peripheral labels can sharpen in place
    // without delaying the first interactive frame.
    if (!revealed) {
      revealed = true
      onReady()
    }
    if (zoom !== zoomGoal || scroll !== target || spin !== spinGoal || phase !== 'idle' || physical !== wrap(target,count)
      || elapsed < 500 || now - touchedAt < 500) invalidate()
  }

  const monitor = new ResizeObserver(resize)
  monitor.observe(host)
  host.prepend(renderer.domElement)
  install(0)
  resize()
  motion.addEventListener('change',invalidate)
  return {
    setTeamMode(enabled: boolean) {
      if (zoomGoal === Number(enabled)) return
      zoomGoal = Number(enabled)
      last = performance.now()
      invalidate()
    },
    select(position: number) {
      spinGoal += (position-target) * Math.PI * 2
      target = position
      invalidate()
    },
    turn(direction: number) { spinGoal += direction * Math.PI * 2; invalidate() },
    press(key: Key) { pressed = key; pressedAt = performance.now(); invalidate() },
    touch(index: number) { touched = index; touchedAt = performance.now(); invalidate() },
    dispose() {
      closed = true
      cancelAnimationFrame(frame)
      monitor.disconnect()
      motion.removeEventListener('change',invalidate)
      surface.attach(null)
      for (const button of Array.from(rail.children) as HTMLElement[]) {
        button.hidden = false
        for (const prop of ['left','top','width']) button.style.removeProperty(prop)
      }
      disposeModels(scene,template)
      environment.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
