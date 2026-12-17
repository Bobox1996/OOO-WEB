import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { canvasFonts } from '@/lib/fonts'
import { folio } from '@/lib/portfolio'
import { settings, type Project } from './settings'

// Keep joint transforms but batch all the small stationary parts of each assembly.
export function batch(root: T.Object3D) {
  const joints = ['Crank', 'Grip', 'KeyA', 'KeyB', 'Team', 'App', 'Rocker']
  const groups = [root, ...joints.flatMap(name => root.getObjectByName(name) || [])]
  root.updateMatrixWorld(true)
  for (const parent of groups.reverse()) {
    const batches = new Map<T.Material, T.BufferGeometry[]>()
    const inverse = parent.matrixWorld.clone().invert()
    const meshes: T.Mesh[] = []
    parent.traverse(o => {
      if (o !== parent && o instanceof T.Mesh && o.userData.batched !== true) meshes.push(o)
    })
    for (const mesh of meshes) {
      const material = mesh.material as T.Material
      const geometry = mesh.geometry.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld))
      mesh.removeFromParent()
      if (!batches.has(material)) batches.set(material, [])
      batches.get(material)!.push(geometry)
    }
    batches.forEach((geometries, material) => {
      const mesh = new T.Mesh(mergeGeometries(geometries), material)
      mesh.userData.batched = true
      parent.add(mesh)
      geometries.forEach(g => g.dispose())
    })
  }
}

// Map the faceplate in local coordinates to keep grain and contact shadows
// registered to the switches through changes in viewing angle.
export function aluminium(body: T.Object3D) {
  const ctx = canvas(1520, 1340)
  const light = ctx.createLinearGradient(0, 200, 1480, 1320)
  for (const [at, value] of [[0,255],[.19,233],[.34,249],[.56,219],[.78,198],[.92,227],[1,207]]) {
    light.addColorStop(at, 'rgb('+value+','+value+','+value+')')
  }
  ctx.fillStyle = light
  ctx.fillRect(0,0,1520,1340)
  const grain = ctx.getImageData(0,0,1520,1340)
  for (let i=0; i<grain.data.length; i+=4) {
    const level = grain.data[i] + (Math.random()-.5)*18
    grain.data[i] = grain.data[i+1] = grain.data[i+2] = level
  }
  ctx.putImageData(grain,0,0)
  for (const [blur,y,alpha] of [[24,15,.42],[8,7,.52]]) {
    ctx.shadowColor = 'rgba(36,32,27,'+alpha+')'
    ctx.shadowBlur = blur
    ctx.shadowOffsetX = y*.48
    ctx.shadowOffsetY = y
    ctx.fillStyle = '#373739'
    ctx.beginPath()
    ctx.roundRect(42,44,1436,865,46)
    ctx.roundRect(118,1062,344,116,21)
    ctx.roundRect(232,949,116,342,21)
    for (const x of [666,854]) ctx.roundRect(x-73,1138,146,48,24)
    for (const [x,y] of [[1089,1153],[1312,1075]]) ctx.roundRect(x-95,y-95,190,190,95)
    ctx.fill()
  }
  const map = new T.CanvasTexture(ctx.canvas)
  map.colorSpace = T.SRGBColorSpace
  body.traverse(o => {
    if (!(o instanceof T.Mesh) || o.material.name !== 'Aluminium' || o.parent !== body) return
    const p = o.geometry.getAttribute('position')
    const uv = new Float32Array(2*p.count)
    for (let i=0; i<p.count; i++) {
      uv[2*i] = .5 + p.getX(i)/settings.face.width
      uv[2*i+1] = .5 + p.getY(i)/settings.face.height
    }
    o.geometry.setAttribute('uv',new T.BufferAttribute(uv,2))
    o.material = o.material.clone()
    o.material.color.set('#f5f5f6')
    o.material.map = map
  })
}

// Soft boxes and negative flags on an equirectangular studio dome.
export function studio(scene: T.Scene) {
  const w = 512, h = 256, pixels = new Uint16Array(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / w, v = y / h
    const band = u + .26 * v
    let intensity = .36 + v * .47
    if (v < .26 || (band > .89 && band < .953)) intensity *= .13
    if (v > .58 && v < .91 && band > .54 && band < .864) intensity += 2.6
    if (v > .32 && v < .84 && u > .254 && u < .29) intensity += 3.3
    if (v > .3 && v < .78 && u > .9 && u < .99) intensity += 3.9
    if (v > .87) intensity += 1.4
    const i = 4 * (y * w + x)
    pixels[i] = pixels[i+1] = pixels[i+2] = T.DataUtils.toHalfFloat(intensity)
    pixels[i+3] = T.DataUtils.toHalfFloat(1)
  }
  const map = new T.DataTexture(pixels, w, h, T.RGBAFormat, T.HalfFloatType)
  map.mapping = T.EquirectangularReflectionMapping
  map.needsUpdate = true
  scene.environment = map
  scene.environmentIntensity = settings.light.studio
  const key = new T.DirectionalLight(0xfffcf7, settings.light.key)
  key.position.set(-5, 7, 5)
  const fill = new T.DirectionalLight(0xf5f9ff, settings.light.fill)
  fill.position.set(4, 1, 4)
  scene.add(key, fill)
  return map
}

function canvas(width: number, height: number) {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  return c.getContext('2d')!
}

// Baked soft contact and cast shadows move with the objects, including in reduced motion.
export function shadow(w: number, h: number, depth: number, corner: number) {
  const ctx = canvas(768, 768)
  const x = 120, y = 120, size = 528
  ctx.fillStyle = '#3e352b'
  for (const [blur, dy, alpha] of [[64, 45, .24], [21, 17, .24], [6, 4, .22]]) {
    ctx.shadowColor = 'rgba(36,28,22,' + alpha + ')'
    ctx.shadowBlur = blur
    ctx.shadowOffsetY = dy
    ctx.shadowOffsetX = dy * .33
    ctx.beginPath()
    ctx.roundRect(x + 7, y + 7, size - 14, size - 14, corner)
    ctx.fill()
  }
  // Leave the centre clear even when the model lifts away from it.
  ctx.clearRect(x + 26, y + 26, size - 52, size - 52)
  const tex = new T.CanvasTexture(ctx.canvas)
  const plane = new T.Mesh(new T.PlaneGeometry(w*768/size, h*768/size),
    new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }))
  plane.position.z = depth
  plane.renderOrder = -2
  return plane
}

function artwork(item: Project, index: number, fonts: ReturnType<typeof canvasFonts>, invalidate: () => void) {
  const ctx = canvas(640, 540)
  const texture = new T.CanvasTexture(ctx.canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  ctx.fillStyle = '#faf9f3'
  ctx.fillRect(0,0,640,540)
  ctx.fillStyle = '#222'
  const title = item.title
  const lines = [title]
  let size = 42
  const font = () => { ctx.font = '430 ' + size + 'px ' + fonts.title }
  font()
  if (ctx.measureText(title).width > 592) {
    const words = title.includes(' ') ? title.split(' ') : Array.from(title)
    const split = title.includes(' ') ? ' ' : ''
    const middle = Math.floor(title.length / 2)
    let stop = 1
    while (stop < words.length - 1 && words.slice(0,stop).join(split).length < middle - 3) stop++
    lines.splice(0,1,words.slice(0, stop).join(split), words.slice(stop).join(split))
    while (size > 33 && lines.some(line => ctx.measureText(line).width > 592)) { size--; font() }
  }
  const height = lines.length === 2 ? 384 : 407
  lines.forEach((line,i) => ctx.fillText(line, 23, height + size + 5 + i*size, 592))
  ctx.font = '29px ' + fonts.body
  ctx.fillText(item.category.split('|')[0].trim().toUpperCase(), 25, 515, 434)
  ctx.fillText('OOO ' + folio(index), 502, 515, 116)
  ctx.beginPath()
  ctx.roundRect(0,0,640,540,20)
  ctx.clip()
  const url = item.images[0]
  ctx.fillStyle = '#eeedea'
  ctx.fillRect(0,0,640,height)
  ctx.fillStyle = '#292a2b'
  ctx.textAlign = 'center'
  ctx.font = url ? '410 320px ' + fonts.title : '28px ' + fonts.body
  ctx.fillText(url ? folio(index) : 'Image unavailable', 320, height/2 + (url ? 98 : 0))
  if (url && item.cover) {
    const img = new Image()
    function draw(source: HTMLImageElement) {
      const scale = Math.max(640 / source.width, height / source.height)
      ctx.drawImage(source, (source.width - 640/scale)/2, (source.height - height/scale)*.40,
        640/scale, height/scale, 0,0,640,height)
      texture.needsUpdate = true
      invalidate()
    }
    const tiny = new Image()
    if (item.cover.placeholder) {
      tiny.onload = () => draw(tiny)
      tiny.src = item.cover.placeholder
    }
    img.onload = () => {
      tiny.onload = null
      draw(img)
    }
    img.onerror = () => {
      img.onerror = () => {
        if (item.cover?.placeholder) return
        ctx.fillStyle = '#d1d1ce'
        ctx.fillRect(0,0,640,height)
        ctx.fillStyle = '#545457'
        ctx.font = '28px ' + fonts.body
        ctx.fillText('Image unavailable', 320, height/2)
        texture.needsUpdate = true
        invalidate()
      }
      img.crossOrigin = 'anonymous'
      img.src = url
    }
    // Match the screen's URL and request mode to reuse its download and decode.
    img.src = item.cover.src
    texture.addEventListener('dispose', () => { tiny.onload = img.onerror = img.onload = null })
  }
  return texture
}

export function cartridge(template: T.Object3D, item: Project, index: number, fonts: ReturnType<typeof canvasFonts>, invalidate: () => void) {
  const model = template.clone(true)
  const tint = new T.Color(settings.palette[index % settings.palette.length])
  model.traverse(mesh => {
    if (!(mesh instanceof T.Mesh)) return
    const base = mesh.material as T.MeshStandardMaterial
    if (['Moulding','Resin','Board','Traces'].includes(base.name)) {
      const material = base.clone()
      material.color.copy(tint)
      if (base.name === 'Board') material.color.multiplyScalar(.20)
      if (base.name === 'Moulding') { material.opacity = .68; material.metalness = .36 }
      if (base.name === 'Traces') material.color.lerp(new T.Color(0xffffff), .34)
      if (base.name === 'Resin') { material.opacity = .4; material.depthWrite = false; mesh.renderOrder = 2 }
      mesh.material = material
    }
  })
  const label = new T.Mesh(new T.PlaneGeometry(1.604,1.349),
    new T.MeshBasicMaterial({ map: artwork(item, index, fonts, invalidate) }))
  label.position.set(-.031, 0, .109)
  model.add(label)
  const ctx = canvas(128, 256)
  ctx.fillStyle = '#ffffff'
  ctx.font = '460 82px ' + fonts.title
  ctx.fillText(folio(index), 13, 158, 105)
  const stamp = new T.Mesh(new T.PlaneGeometry(.228,.456),
    new T.MeshBasicMaterial({ map: new T.CanvasTexture(ctx.canvas), transparent: true, depthWrite: false }))
  stamp.position.set(.94, 0, .105)
  stamp.renderOrder = 3
  model.add(stamp)
  return model
}

export function disposeModels(...roots: T.Object3D[]) {
  const resources = new Set<T.Material | T.Texture | T.BufferGeometry>()
  for (const root of roots) root.traverse(o => {
    if (!(o instanceof T.Mesh)) return
    resources.add(o.geometry)
    resources.add(o.material)
    if (o.material.map) resources.add(o.material.map)
  })
  resources.forEach(r => r.dispose())
}
