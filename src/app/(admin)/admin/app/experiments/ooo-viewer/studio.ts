import * as T from 'three/webgpu'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { panorama, contactShadow } from './lighting'
import { asset, backgrounds, type Lighting, type Product, type Settings } from './library'

function release(root: T.Object3D) {
  const textures = new Set<T.Texture>()
  root.traverse(obj => {
    const mesh = obj as T.Mesh
    mesh.geometry?.dispose()
    if ((mesh as T.SkinnedMesh).isSkinnedMesh) (mesh as T.SkinnedMesh).skeleton.dispose()
    if (!mesh.material) return
    for (const mat of [mesh.material].flat()) {
      for (const value of Object.values(mat)) if (value instanceof T.Texture) textures.add(value)
      mat.dispose()
    }
  })
  textures.forEach(texture => {
    texture.dispose()
    if (typeof ImageBitmap !== 'undefined' && texture.image instanceof ImageBitmap) texture.image.close()
  })
}

function validate(file: ArrayBuffer) {
  const data = new DataView(file)
  if (file.byteLength < 24 || data.getUint32(0, true) !== 0x46546c67 ||
    data.getUint32(4, true) !== 2 || data.getUint32(8, true) !== file.byteLength ||
    data.getUint32(16, true) !== 0x4e4f534a) throw Error('Choose a valid GLB 2.0 file.')
  const length = data.getUint32(12, true)
  const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, length)))
  for (const resource of [...(doc.buffers || []), ...(doc.images || [])]) {
    if (resource.uri && !resource.uri.startsWith('data:')) throw Error('Export a GLB with embedded textures and buffers.')
  }
}

export async function createStudio(host: HTMLElement) {
  const renderer = new T.WebGPURenderer({ antialias: true, alpha: true })
  await renderer.init()
  const backend = 'isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL 2'
  const canvas = renderer.domElement
  canvas.setAttribute('aria-label', '3D model. Drag to orbit, scroll to zoom, right-drag to pan.')
  renderer.setClearColor(0, 0)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  host.append(canvas)

  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(31, 1, .003, 150)
  const orbit = new OrbitControls(camera, canvas)
  orbit.enableDamping = true
  orbit.dampingFactor = .15
  orbit.minDistance = .02
  orbit.maxDistance = 80
  orbit.autoRotateSpeed = 1.45
  const key = new T.DirectionalLight(0xfff9ee, 1.45)
  key.position.set(-3, 5, 4)
  key.castShadow = true
  key.shadow.mapSize.set(1536, 1536)
  key.shadow.normalBias = .003
  key.shadow.bias = -.00015
  key.shadow.radius = 2.2
  key.shadow.autoUpdate = false
  Object.assign(key.shadow.camera, { left: -2, right: 2, bottom: -2, top: 2, near: 3, far: 11 })
  key.shadow.camera.updateProjectionMatrix()
  const rim = new T.DirectionalLight(0xe4eeff, .65)
  rim.position.set(3, 2, -4)
  scene.add(key, rim)
  const environments = new Map<Lighting, T.DataTexture>()
  const codecs = new T.LoadingManager()
  codecs.setURLModifier(url => asset(url.endsWith('.js') ? url + '.txt' : url))
  const draco = new DRACOLoader(codecs).setWorkerLimit(2)
  const ktx = new KTX2Loader(codecs).setWorkerLimit(2).detectSupport(renderer)
  const modelManager = new T.LoadingManager()
  modelManager.setURLModifier(url => {
    if (/^(data:|blob:)/.test(url)) return url
    throw Error('Use a self-contained GLB file.')
  })
  const loader = new GLTFLoader(modelManager).setDRACOLoader(draco).setKTX2Loader(ktx).setMeshoptDecoder(MeshoptDecoder)

  let model: T.Group | null = null
  let disposed = false, frame = 0, fit = 1, last = 0
  let sample = ''
  let dimensions = new T.Vector3(2, 2, 2)
  const draw = () => renderer.render(scene, camera)
  function animate(time: number) {
    frame = 0
    if (disposed || !model) return
    const changed = orbit.update(Math.min(.05, (time - last) / 1000))
    last = time
    draw()
    if (changed || orbit.autoRotate) invalidate()
  }
  function invalidate() {
    if (!frame && !disposed) frame = requestAnimationFrame(animate)
  }
  orbit.addEventListener('change', invalidate)

  function setLighting(settings: Settings) {
    if (!environments.has(settings.light)) environments.set(settings.light, panorama(settings.light))
    scene.environment = environments.get(settings.light)!
    scene.environmentIntensity = settings.light === 'Overcast' ? .72 : .66
    key.color.set(settings.light === 'Sunset' ? 0xffbb7b : settings.light === 'Overcast' ? 0xe1ecff : 0xfff9ee)
    key.intensity = settings.light === 'Overcast' ? .65 : 2.15
    renderer.toneMappingExposure = settings.exposure
    invalidate()
  }
  function fitDistance() {
    const aperture = Math.tan(camera.fov * Math.PI / 360)
    const size = sample === 'bloom' ? .59 : sample === 'pavilion' ? .73 : .65
    const w = dimensions.x, h = dimensions.y, d = dimensions.z
    const span = sample === 'bloom' ? Math.max(h, w / camera.aspect)
      : Math.max((w * .83 + d * .55) / camera.aspect, h * .96 + (.55 * w + .83 * d) * .28)
    return span / (2 * aperture * size) + (sample === 'bloom' ? .05 : .28)
  }
  function resize() {
    const w = host.clientWidth, h = host.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    const nextFit = fitDistance()
    if (model) camera.position.sub(orbit.target).multiplyScalar(nextFit / fit).add(orbit.target)
    fit = nextFit
    invalidate()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  resize()

  function reset(item?: Product) {
    orbit.autoRotate = false
    orbit.enableDamping = false
    orbit.update()
    const view = item?.view
    orbit.target.set(0, 0, 0)
    if (view) {
      orbit.target.fromArray(view.target)
      camera.position.fromArray(view.position).sub(orbit.target).multiplyScalar(fit / view.fit).add(orbit.target)
    } else {
      camera.position.fromArray(sample === 'bloom' ? [.11, .18, 1] : [4, 2.1, 6])
      camera.position.setLength(fit)
    }
    orbit.update()
    orbit.enableDamping = true
    invalidate()
  }
  async function show(blob: Blob, item: Product, settings: Settings) {
    const file = await blob.arrayBuffer()
    validate(file)
    const gltf = await loader.parseAsync(file, '')
    const source = gltf.scene
    if (disposed) { release(source); return }
    const box = new T.Box3().setFromObject(source, true)
    const extent = box.getSize(new T.Vector3())
    const scale = 2 / Math.max(extent.x, extent.y, extent.z)
    if (!Number.isFinite(scale) || scale <= 0) { release(source); throw Error('No visible geometry in this file.') }
    const centered = new T.Group()
    source.traverse(obj => {
      if (!(obj as T.Mesh).isMesh) return
      obj.castShadow = true
      obj.receiveShadow = true
    })
    key.shadow.needsUpdate = true
    centered.add(source)
    centered.scale.setScalar(scale)
    centered.position.copy(box.getCenter(new T.Vector3())).multiplyScalar(-scale)
    centered.updateMatrixWorld(true)
    const next = new T.Group()
    next.add(centered, contactShadow(centered, -extent.y * scale / 2))
    const prev = model
    const previousCamera = snapshotView()
    const oldSize = dimensions, oldSample = sample
    if (prev) scene.remove(prev)
    model = next
    scene.add(next)
    sample = item.sample ? item.id : ''
    dimensions = extent.multiplyScalar(scale)
    fit = fitDistance()
    reset(item)
    setLighting(settings)
    try {
      draw()
    } catch (e) {
      scene.remove(next)
      release(next)
      model = prev
      dimensions = oldSize
      sample = oldSample
      fit = previousCamera.fit
      if (prev) scene.add(prev)
      camera.position.fromArray(previousCamera.position)
      orbit.target.fromArray(previousCamera.target)
      orbit.update()
      throw e
    }
    if (prev) release(prev)
  }
  function snapshotView() { return { position: camera.position.toArray(), target: orbit.target.toArray(), fit } }
  function snapshot(settings: Settings) {
    draw()
    const thumb = document.createElement('canvas')
    thumb.width = thumb.height = 256
    const ctx = thumb.getContext('2d')!
    ctx.fillStyle = backgrounds[settings.background]
    ctx.fillRect(0, 0, 256, 256)
    const side = Math.max(Math.min(canvas.width, canvas.height), canvas.width * .78)
    ctx.drawImage(canvas, (canvas.width - side) / 2, (canvas.height - side) / 2, side, side, 0, 0, 256, 256)
    return { thumb: thumb.toDataURL('image/webp', .91), view: snapshotView() }
  }
  function dispose() {
    disposed = true
    observer.disconnect()
    cancelAnimationFrame(frame)
    orbit.dispose()
    key.shadow.dispose()
    if (model) release(model)
    environments.forEach(texture => texture.dispose())
    draco.dispose()
    ktx.dispose()
    renderer.dispose()
    canvas.remove()
  }
  return {
    backend, dispose, show, setLighting, snapshot,
    rotate(enabled: boolean) { orbit.autoRotate = enabled; invalidate() },
    reset: () => reset(),
  }
}

export type Studio = Awaited<ReturnType<typeof createStudio>>
