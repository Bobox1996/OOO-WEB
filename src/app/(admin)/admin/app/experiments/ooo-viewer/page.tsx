'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { Studio } from './studio'
import { asset, backgrounds, combineProducts, defaults, listProducts, presets, readModel, removeProduct, samples, writeProduct, type Product, type Settings } from './library'
import { createClient } from '@/services/supabase/client'
import { canEdit, cloudDelete, cloudFile, cloudSave, SyncError } from './cloud'
import { CloudDialog, useCloud, type Cloud } from './sync'
import Icon, { type Glyph } from './icons'
import s from './viewer.module.css'

function Tool({ icon, label, onClick, pressed, disabled }: {
  icon: Glyph, label: string, onClick: () => void, pressed?: boolean, disabled?: boolean
}) {
  return <button type="button" className={s.tool} aria-label={label} title={label} onClick={onClick}
    aria-pressed={pressed} disabled={disabled}><Icon name={icon} /></button>
}

const serial = (n: number) => String(n).padStart(2, '0')
const fileSize = (n: number) => n >= 1048576 ? (n / 1048576).toFixed(2) + ' MB' : Math.ceil(n / 1024) + ' KB'

export default function Viewer() {
  const cloud = useCloud()
  return <Workspace key={cloud.generation} cloud={cloud} />
}

function modelFile(item: Product) {
  return item.cloud && !item.sample ? cloudFile(createClient(), item) : readModel(item)
}

function Workspace({ cloud }: { cloud: Cloud }) {
  const host = useRef<HTMLDivElement>(null)
  const studio = useRef<Studio | null>(null)
  const upload = useRef<HTMLInputElement>(null)
  const help = useRef<HTMLDialogElement>(null)
  const blob = useRef<Blob | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [current, setCurrent] = useState<Product>(samples[0])
  const [collection, setCollection] = useState<Product[]>([])
  const [settings, setSettings] = useState(defaults)
  const [backend, setBackend] = useState('')
  const [busy, setBusy] = useState('Loading studio')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [drag, setDrag] = useState(false)
  const [hide, setHide] = useState(false)
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [full, setFull] = useState(false)
  const [spinning, setSpinning] = useState(false)
  const [menu, setMenu] = useState('')
  const [returnUrl, setReturnUrl] = useState('')
  const [dialog, setDialog] = useState<'sync' | 'save' | null>(null)
  const [localFallback, setLocalFallback] = useState(false)
  const { products, pending } = combineProducts(collection, cloud.entries)
  const active = products.findIndex(p => p.id === current.id)
  const readOnly = !canEdit(current, cloud.user?.id)
  const disabled = !!busy || !backend

  const notify = useCallback((text: string) => {
    if (timer.current) clearTimeout(timer.current)
    setMessage(text)
    timer.current = setTimeout(() => setMessage(''), 2700)
  }, [])

  useEffect(() => {
    let stopped = false
    async function start() {
      if (location.pathname.startsWith('/admin/app/')) setReturnUrl('/admin/app')
      else if (location.pathname.startsWith('/app/')) setReturnUrl('/app')
      const { createStudio } = await import('./studio')
      if (stopped || !host.current) return
      const engine = await createStudio(host.current)
      if (stopped) { engine.dispose(); return }
      studio.current = engine
      setBackend(engine.backend)
      const entries = await listProducts().catch(() => {
        notify('Storage unavailable. You can still preview files.')
        return []
      })
      if (stopped) return
      setCollection(entries)
      const first = entries.find(item => item.id === 'bloom') ?? samples[0]
      const file = await readModel(first)
      if (stopped) return
      await engine.show(file, first, first.settings ?? defaults)
      if (stopped) return
      blob.current = file
      setCurrent(first)
      setSettings(first.settings ?? defaults)
    }
    start().catch(() => {
      if (!stopped) setError(studio.current ? 'Unable to open the sample. Try another model.' : '3D unavailable. Enable WebGPU or WebGL 2 and reload.')
    }).finally(() => { if (!stopped) setBusy('') })
    const syncFull = () => setFull(!!document.fullscreenElement)
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setHide(false); setMenu(''); setDrag(false) }
    }
    document.addEventListener('fullscreenchange', syncFull)
    window.addEventListener('keydown', escape)
    return () => {
      stopped = true
      if (timer.current) clearTimeout(timer.current)
      document.removeEventListener('fullscreenchange', syncFull)
      window.removeEventListener('keydown', escape)
      studio.current?.dispose()
      studio.current = null
    }
  }, [notify])

  function configure(next: Settings) {
    setSettings(next)
    studio.current?.setLighting(next)
  }
  async function open(item: Product, incoming?: File) {
    const engine = studio.current
    if (!engine || busy) return
    if (active === -1 && !window.confirm('Discard the unsaved model?')) return
    setBusy('Opening model')
    setLocalFallback(false)
    setError('')
    setMessage('')
    setMenu('')
    setSpinning(false)
    engine.rotate(false)
    try {
      const file = incoming ?? await modelFile(item)
      if (engine !== studio.current) return
      const next = item.settings ?? (incoming ? settings : defaults)
      await engine.show(file, item, next)
      if (engine !== studio.current) return
      blob.current = file
      setCurrent(item)
      setSettings(next)
      if (incoming) setLibraryOpen(false)
    } catch (e) {
      engine.setLighting(settings)
      const reason = e instanceof Error && /^(Choose|Export|No visible|Model unavailable|Sample unavailable)/.test(e.message)
      setError(reason ? e.message : 'Could not load this model. Check the GLB and its textures.')
    } finally {
      setBusy('')
    }
  }
  function choose(file?: File) {
    if (!file || disabled) return
    if (!/\.glb$/i.test(file.name)) { setError('Choose a .glb model.'); return }
    void open({ id: crypto.randomUUID(), name: file.name.slice(0, -4) || 'Untitled',
      bytes: file.size, filename: file.name, thumb: '' }, file)
  }
  async function save(local = false) {
    const engine = studio.current
    if (!blob.current || !engine || busy || readOnly) return
    if (!local && !cloud.ready) { setDialog('save'); return }
    setDialog(null)
    setLocalFallback(false)
    setError('')
    setBusy(local ? 'Saving locally' : 'Saving to cloud')
    try {
      engine.rotate(false)
      setSpinning(false)
      let item: Product = { ...current, ...engine.snapshot(settings), settings, savedAt: Date.now() }
      if (local) {
        if (item.cloud) throw new SyncError('Reconnect to save this cloud model.')
        await writeProduct(item, blob.current)
        setCollection(prev => [item, ...prev.filter(p => p.id !== item.id)])
      } else {
        if (!cloud.user) throw new SyncError('Sign in to save to the cloud.')
        const existing = cloud.entries.find(p => p.id === item.id)
        if (existing && !item.cloud) {
          if (!window.confirm('Replace the cloud view for "' + item.name + '" with this view?')) return
          item.cloud = existing.cloud
        }
        item = await cloudSave(createClient(), cloud.user.id, item, blob.current)
        cloud.update(item)
      }
      setCurrent(item)
      setLibraryOpen(true)
      document.querySelector('.' + s.library + ' ul')?.scrollTo(0, 0)
      notify(local ? 'Saved on this device only' : cloud.publishing ? 'Published to the public library' : 'Saved to your cloud library')
    } catch (e) {
      setLocalFallback(!local && !current.cloud && !cloud.entries.some(item => item.id === current.id))
      setError(e instanceof SyncError ? e.message : local
        ? 'Local save failed. Check available browser storage.' : 'Cloud save failed. Check your connection and retry.')
    } finally { setBusy('') }
  }
  async function importLocal() {
    if (!cloud.user || !cloud.ready || busy || !pending.length) return
    const account = cloud.user
    const action = cloud.publishing ? 'Publish ' + pending.length + ' local item(s) for everyone to view' :
      'Copy ' + pending.length + ' local item(s) to ' + account.email
    if (!window.confirm(action + '? Originals will stay in this browser.')) return
    setError('')
    let failed = 0
    try {
      for (const [index, item] of pending.entries()) {
        if (!studio.current) return
        setBusy('Syncing ' + (index + 1) + ' / ' + pending.length)
        try {
          const file = await readModel(item)
          if (!studio.current) return
          const saved = await cloudSave(createClient(), account.id, item, file)
          cloud.update(saved)
          if (current.id === saved.id) setCurrent(saved)
        } catch { failed++ }
      }
      if (failed) setError(failed + ' item(s) could not sync. Local copies are safe. Refresh and retry.')
      else notify(cloud.publishing ? 'Published to the public library' : 'Synced ' + pending.length + ' item(s) to your cloud library')
    } finally { setBusy('') }
  }
  async function remove(item: Product) {
    setMenu('')
    if (!canEdit(item, cloud.user?.id)) return
    const destination = !item.cloud ? 'this browser?' : cloud.publishing
      ? 'the public library for everyone? Any local copies will remain.'
      : 'your cloud library on all devices? Any local copies will remain.'
    if (!window.confirm('Delete "' + item.name + '" from ' + destination)) return
    setError('')
    try {
      if (current.id === item.id) await open(samples[0])
      setBusy('Removing')
      if (item.cloud) {
        if (!cloud.ready || !cloud.user) throw new SyncError('Reconnect to manage cloud models.')
        await cloudDelete(createClient(), item, cloud.user.id)
        cloud.update(item, true)
      } else {
        await removeProduct(item.id)
        setCollection(prev => prev.filter(p => p.id !== item.id))
      }
      notify(item.cloud ? 'Removed from your cloud library' : 'Removed from this browser')
    } catch (e) { setError(e instanceof SyncError ? e.message : 'Could not remove this model.') }
    finally { setBusy('') }
  }
  async function download(item: Product) {
    setMenu('')
    try {
      const a = document.createElement('a')
      const file = await modelFile(item)
      if (!studio.current) return
      a.href = URL.createObjectURL(file)
      a.download = item.filename
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 60000)
    } catch { setError('Could not download this model.') }
  }
  async function fullscreen() {
    if (document.fullscreenElement) return document.exitFullscreen()
    if (!document.fullscreenEnabled) { setHide(!hide); return }
    try { await document.documentElement.requestFullscreen() } catch { setHide(!hide) }
  }
  function step(delta: number) {
    const i = active < 0 ? 0 : (active + delta + products.length) % products.length
    void open(products[i])
  }

  const brand = <><span className={s.mark} style={{ backgroundImage: 'url(' + asset('mark.png') + ')' }} />
    <span>Out of Office</span></>
  return (
    <main className={s.app} data-hidden={hide} onClick={e => {
      if (!(e.target as Element).closest('[data-options]')) setMenu('')
    }}
      onDragOver={e => { e.preventDefault(); if (!disabled) setDrag(true) }}
      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDrag(false) }}
      onDrop={e => { e.preventDefault(); setDrag(false); choose(e.dataTransfer.files[0]) }}>
      <section className={s.stage} aria-label="3D viewer" data-dark={settings.background === 3}
        style={{ backgroundColor: backgrounds[settings.background] }}>
        <div className={s.canvas} ref={host} />
        <header className={s.top}>
          <div className={s.brandRow}>
            {returnUrl ? <a className={s.brand} href={returnUrl} title="Back to APP">{brand}</a> :
              <span className={s.brand}>{brand}</span>}
            <span className={s.tag}>3D Viewer</span>
          </div>
          <div className={s.tools}>
            <Tool icon="orbit" label="Auto rotate" pressed={spinning} disabled={disabled} onClick={() => {
              studio.current?.rotate(!spinning); setSpinning(!spinning)
            }} />
            <Tool icon="rotate" label="Reset view" disabled={disabled} onClick={() => { studio.current?.reset(); setSpinning(false) }} />
            <Tool icon={full ? 'exit' : 'frame'} label={full ? 'Exit fullscreen' : 'Fullscreen'} onClick={fullscreen} />
            {hide && <Tool icon="panel" label="Show controls" onClick={() => setHide(false)} />}
          </div>
        </header>
        <div className={s.caption}>
          <span>{active === -1 ? 'Unsaved' : <>{serial(active + 1)} <i>/</i> {serial(products.length)}</>}</span>
          <h1 title={current.name}>{current.name}</h1>
        </div>
        <div className={s.pager}>
          <Tool icon="prev" label="Previous model" disabled={disabled} onClick={() => step(-1)} />
          {products.map((item, index) => Math.abs(index - Math.max(2, Math.min(active, products.length - 3))) <= 2 &&
            <button key={item.id} className={s.dot} disabled={disabled} aria-label={'View ' + item.name}
              aria-pressed={active === index} onClick={() => open(item)} />)}
          <Tool icon="next" label="Next model" disabled={disabled} onClick={() => step(1)} />
        </div>
        <button className={s.hint} onClick={() => help.current?.showModal()} title="Viewer controls" aria-label="Viewer controls">
          <svg width="15" height="21" viewBox="0 0 16 22" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <rect x="1" y="1" width="14" height="20" rx="7" /><path d="M8 5v4" strokeLinecap="round" />
          </svg>Drag to orbit</button>
        {(error || busy || message) && <div className={s.toast} role={error ? 'alert' : 'status'}>
          {error || busy || message}
          {error && localFallback && <button className={s.link} onClick={() => save(true)}>Save on this device</button>}
          {error && <Tool icon="close" label="Dismiss" onClick={() => { setError(''); setLocalFallback(false) }} />}</div>}
      </section>
      {!hide && <aside className={s.panel} aria-label="Control panel" data-library={libraryOpen}>
        <div className={s.panelHead}>
          <div className={s.label}><h2>Model</h2><Tool icon="panel" label="Hide controls" onClick={() => setHide(true)} /></div>
          <div className={s.actions}>
            <input type="file" accept=".glb,model/gltf-binary" hidden ref={upload} onChange={e => {
              choose(e.target.files?.[0]); e.target.value = ''
            }} />
            <button disabled={disabled} onClick={() => upload.current?.click()}><Icon name="upload" size={17} /> Upload GLB</button>
            <button disabled={disabled || cloud.checking || readOnly} onClick={() => save()}
              title={readOnly ? 'Public preview · read only' : cloud.publishing ? 'Publish for everyone to view' : 'Save model'}>
              <Icon name="save" size={17} /> {cloud.publishing ? 'Publish' : 'Save'}
            </button>
          </div>
        </div>
        <div className={s.mobileTabs}>
          <button aria-pressed={!libraryOpen} onClick={() => setLibraryOpen(false)}>Environment</button>
          <button aria-pressed={libraryOpen} onClick={() => setLibraryOpen(true)}>Product Library ({products.length})</button>
          <Tool icon="help" label="Viewer help" onClick={() => help.current?.showModal()} />
        </div>
        <section className={s.environment}>
          <div className={s.label}><h2>Environment</h2>
            <Tool icon="rotate" label="Reset environment" disabled={disabled} onClick={() => configure(defaults)} /></div>
          <div className={s.presets}>
            {presets.map(light => <button key={light} disabled={disabled} aria-pressed={settings.light === light}
              onClick={() => configure({ ...settings, light })}>
              <span className={s.ball} data-preset={light} />{light}</button>)}
          </div>
          <label className={s.exposure}>Exposure
            <input aria-label="Exposure" type="range" min=".2" max="2.2" step=".05" disabled={disabled} value={settings.exposure}
              style={{ backgroundSize: (settings.exposure - .2) * 50 + '% 100%' }}
              onChange={e => configure({ ...settings, exposure: Number(e.target.value) })} />
            <output>{settings.exposure.toFixed(2)}</output>
          </label>
          <div className={s.bg}>Background<div>
            {backgrounds.map((color, i) => <button key={color} aria-label={['Pearl', 'White', 'Sand', 'Graphite'][i]}
              aria-pressed={settings.background === i} style={{ background: color }} disabled={disabled}
              onClick={() => configure({ ...settings, background: i })} />)}
          </div></div>
        </section>
        <section className={s.library}>
          <div className={s.label}><h2>Product Library</h2><span>{serial(products.length)}</span></div>
          <div className={s.sync} data-active={!cloud.checking && !cloud.issue}>
            <button disabled={!!busy || cloud.checking} onClick={() => setDialog('sync')} title={cloud.user?.email}
              aria-label={cloud.user ? 'Cloud account' : 'Sign in'}>
              {cloud.checking ? 'Connecting…' : cloud.issue ? 'Cloud unavailable' : cloud.publishing ? 'OOO Studio' : cloud.ready ? 'Cloud account' : 'Sign in'}
            </button>
            {cloud.ready && pending.length > 0 &&
              <button disabled={disabled} onClick={importLocal}>{cloud.publishing ? 'Publish' : 'Sync'} {pending.length} local</button>}
            {!cloud.checking && <button disabled={!!busy} onClick={async () => {
              setBusy('Refreshing library')
              setError('')
              try { await cloud.refresh() } finally { setBusy('') }
            }}>Refresh</button>}
          </div>
          <ul>{products.map(item => <li key={item.id} data-selected={item.id === current.id}>
            <button className={s.product} disabled={disabled} aria-label={item.name}
              aria-current={item.id === current.id} onClick={() => open(item)}>
              <span className={s.thumb} style={{ backgroundImage: 'url(' + item.thumb + ')' }} />
              <span><strong title={item.name}>{item.name}</strong><small>{item.cloud
                ? item.cloud.userId === cloud.studioId ? 'Public' : 'Cloud'
                : item.sample ? 'GLB' : 'Local'}&nbsp; · &nbsp;{fileSize(item.bytes)}</small></span>
            </button>
            {canEdit(item, cloud.user?.id) && <div data-options><Tool icon="more" label={'More options for ' + item.name} disabled={disabled}
              onClick={() => setMenu(menu === item.id ? '' : item.id)} /></div>}
            {canEdit(item, cloud.user?.id) && menu === item.id && <div className={s.menu}>
              <button onClick={() => download(item)}>Download GLB</button>
              {!item.sample && <button onClick={() => remove(item)}>{item.cloud ? 'Delete from cloud' : 'Delete local'}</button>}
            </div>}
          </li>)}</ul>
        </section>
        <footer className={s.footer}>
          <span>{backend || 'Renderer'} </span>
          <Tool icon="help" label="Help" onClick={() => help.current?.showModal()} />
        </footer>
      </aside>}
      {drag && <div className={s.drop}>Drop a GLB to preview</div>}
      {dialog && <CloudDialog cloud={cloud} saving={dialog === 'save' && !current.cloud}
        close={() => { setDialog(null); setLibraryOpen(true) }}
        saveHere={() => save(true)} saveOnline={() => save()} />}
      <dialog ref={help} className={s.help} onClick={e => { if (e.target === e.currentTarget) help.current?.close() }}>
        <div>
          <div className={s.label}><h2>Viewer controls</h2><Tool icon="close" label="Close" onClick={() => help.current?.close()} /></div>
          <p>Drag to orbit. Right-drag or use two fingers to pan. Scroll or pinch to zoom.</p>
          <p>Drop a self-contained GLB here or use Upload GLB. In Blender, export as glTF 2.0 with the GLB format and embedded textures.</p>
          <p>Explore public OOO models without signing in. Select Refresh for the latest work. Only the OOO studio account can publish models and saved views.</p>
          <p>Sign in to manage your own library across devices. Personal cloud saves stay private.</p>
          <p>Local models stay in this browser until you choose Sync. Clearing site data removes local copies. Use the model menu to download a GLB.</p>
        </div>
      </dialog>
    </main>
  )
}
