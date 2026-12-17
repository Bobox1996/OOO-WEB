import styles from './console.module.css'
import { modelMedia } from './settings'

// Centreline of the three loops in the studio mark, in its original 384 × 334 coordinates.
// Dotted SVG strokes animate even before the console's JavaScript has hydrated.
const loops = [
  'M302 116 C321 43 294 8 246 8 C158 8 8 161 8 259 C8 303 33 326 74 326 C121 326 177 294 233 240 C284 190 334 130 334 94',
  'M334 94 C334 23 142 143 142 260 C142 295 159 313 193 313 C269 313 376 190 376 130',
  'M376 130 C376 45 231 151 231 222 C231 306 376 209 376 130',
]

export default function ConsoleLoader({ onContinue }: { onContinue?: () => void }) {
  return <div className={styles.loader} data-error={!!onContinue}>
    <link rel="preload" href="/console/fonts/bitcount.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
    <link rel="preload" media={modelMedia} href="/console/models/console.glb" as="fetch" crossOrigin="anonymous" />
    <link rel="preload" media={modelMedia} href="/console/models/cartridge.glb" as="fetch" crossOrigin="anonymous" />
    <svg className={styles.mark} viewBox="0 0 384 334" fill="none" stroke="currentColor"
      strokeLinecap="round" aria-hidden="true">
      {loops.map(d => <g key={d}>
        <path d={d} />
        <path d={d} />
        <path d={d} />
        <path d={d} />
        <path d={d} />
      </g>)}
    </svg>
    {onContinue ? <div className={styles.recovery}>
      <p role="alert">3D view unavailable</p>
      <button onClick={() => window.location.reload()}>Retry</button>
      <button onClick={onContinue}>Continue in 2D</button>
    </div> : <span className={styles.loadingText} role="status">LOADING<span>.</span><span>.</span><span>.</span></span>}
    <noscript><a href="/works/archive">View project index</a></noscript>
  </div>
}
