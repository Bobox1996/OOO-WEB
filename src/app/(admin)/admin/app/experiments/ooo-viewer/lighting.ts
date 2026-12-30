import * as THREE from 'three/webgpu'
import type { Lighting } from './library'

// Linear HDR panorama with a cyclorama, broad diffusers, strip lights and black flags.
export function panorama(preset: Lighting) {
  const w = 768, h = w / 2, data = new Uint16Array(w * h * 4)
  const warm = preset === 'Sunset', soft = preset === 'Overcast'
  const azimuth = warm ? 1.05 : soft ? -1.25 : 0
  const light = (a: number, b: number, cx: number, cy: number, sx: number, sy: number, p = 6) =>
    Math.exp(-Math.pow(Math.abs((a - cx) / sx), p) - Math.pow(Math.abs((b - cy) / sy), p))
  let i = 0
  for (let y = 0; y < h; y++) {
    const b = ((y + .5) / h - .5) * Math.PI
    const floor = .34 * Math.min(1, Math.max(0, -b * 2.5))
    for (let x = 0; x < w; x++) {
      const a = ((x + .5) / w * 2 - 1) * Math.PI
      const angle = Math.atan2(Math.sin(a + azimuth), Math.cos(a + azimuth))
      const sweep = .048 + floor + Math.max(0, Math.sin(b)) * (soft ? 1.32 : .46)
      const key = light(angle, b, 2.42, .52, .52, .74, 4) * 3.8
        + light(angle, b, 1.65, .18, .085, .85) * 2.8
        + light(angle, b, -.8, .66, .52, .16) * 4.8
      const fill = light(angle, b, .33, .32, .32, .93) * 1.8
        + light(angle, b, -2.23, .15, .15, .85) * 3
        + light(angle, b, -.19, -.13, .043, .75) * 2.2
        + light(angle, b, 1.28, 1.14, .92, .19) * 2.6
      const base = soft ? .25 + sweep * .8 : sweep
      const k = soft ? key * .26 : key
      const f = soft ? fill * .44 : fill
      data[i++] = THREE.DataUtils.toHalfFloat(base * (soft ? .82 : .98) + k * (warm ? 1.6 : 1) + f * .86)
      data[i++] = THREE.DataUtils.toHalfFloat(base + k * (warm ? .69 : .98) + f * .94)
      data[i++] = THREE.DataUtils.toHalfFloat(base * (soft ? 1.25 : 1.035) + k * (warm ? .25 : .94) + f * (warm ? .9 : 1.08))
      data[i++] = THREE.DataUtils.toHalfFloat(1)
    }
  }
  const texture = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType)
  texture.mapping = THREE.EquirectangularReflectionMapping
  texture.needsUpdate = true
  return texture
}

// Project triangle silhouettes at different heights so contact stays crisp at the feet.
export function contactShadow(model: THREE.Object3D, bottom: number) {
  const canvas = document.createElement('canvas')
  const layer = document.createElement('canvas')
  const n = 512
  canvas.width = canvas.height = layer.width = layer.height = n
  const composite = canvas.getContext('2d')!, mask = layer.getContext('2d')!
  const a = new THREE.Vector3(), b = a.clone(), c = a.clone()
  let count = 0
  model.traverseVisible(obj => {
    const mesh = obj as THREE.Mesh
    if (mesh.isMesh) count += (mesh.geometry.index ?? mesh.geometry.attributes.position).count / 3
  })
  const step = 3 * Math.max(1, Math.ceil(count / 60000))
  for (const [height, blur, alpha] of [[3, 23, .18], [.27, 9, .26], [.048, 2.6, .44]]) {
    mask.clearRect(0, 0, n, n)
    model.traverseVisible(obj => {
      const mesh = obj as THREE.Mesh
      if (!mesh.isMesh) return
      const { attributes: { position }, index } = mesh.geometry
      const project = (v: THREE.Vector3, i: number) => {
        v.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld)
        v.y -= bottom
        v.x = (v.x + v.y * .29) * n / 4 + n / 2
        v.z = (v.z - v.y * .1) * n / 4 + n / 2
      }
      const len = (index ?? position).count
      mask.beginPath()
      for (let i = 0; i + 2 < len; i += step) {
        project(a, i)
        project(b, i + 1)
        project(c, i + 2)
        if ((a.y + b.y + c.y) / 3 > height) continue
        mask.moveTo(a.x, a.z)
        if ((b.x - a.x) * (c.z - a.z) < (c.x - a.x) * (b.z - a.z)) {
          mask.lineTo(c.x, c.z)
          mask.lineTo(b.x, b.z)
        } else {
          mask.lineTo(b.x, b.z)
          mask.lineTo(c.x, c.z)
        }
        mask.closePath()
        if (i % (step * 350) === 0) { mask.fill(); mask.beginPath() }
      }
      mask.fill()
    })
    composite.filter = 'blur(' + blur + 'px)'
    composite.globalAlpha = alpha
    composite.drawImage(layer, 0, 0)
  }
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false, toneMapped: false,
  }))
  plane.rotation.x = -Math.PI / 2
  plane.position.y = bottom - .001
  return plane
}
