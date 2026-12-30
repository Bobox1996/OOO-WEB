const paths = {
  upload: 'M12 16V3m-5 5 5-5 5 5M4 14v5a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5',
  save: 'M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4Z',
  rotate: 'M19.5 10A8 8 0 1 0 18 17M20 4v6h-6',
  orbit: 'M6 16.4C3.6 15.5 2 14 2 12c0-3 4.5-5.5 10-5.5S22 9 22 12s-4.5 5.5-10 5.5H9m3.5-3.5L9 17.5l3.5 3.5M10 3l5 3.5-5 3.5',
  frame: 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  exit: 'M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4',
  panel: 'M3 4h18v16H3zM15 4v16',
  prev: 'm14.5 6-6 6 6 6',
  next: 'm9.5 6 6 6-6 6',
  more: 'M5 12h.1m6.9 0h.1m6.9 0h.1',
  close: 'm6 6 12 12m0-12L6 18',
  download: 'M12 3v13m5-5-5 5-5-5M4 16v4h16v-4',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9 9a3 3 0 1 1 4 2.8c-1 .5-1 1.3-1 2.1M12 17h.01',
  check: 'm5 13 4 4L19 7',
  minus: 'M5 12h14',
  plus: 'M5 12h14m-7-7v14',
  cube: 'm12 2 9 5v10l-9 5-9-5V7ZM3 7l9 5 9-5m-9 5v10',
}
export type Glyph = keyof typeof paths
export default function Icon({ name, size = 20 }: { name: Glyph, size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true"
    stroke="currentColor" strokeWidth={name === 'more' ? 3 : 1.65} strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>
}
