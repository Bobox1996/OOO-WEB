// Only opt-in, self-contained experiments get a public route. Read the same
// manifests as Admin → APP without shipping the experiments on the home page.
import planet from '../app/(admin)/admin/app/experiments/my-little-planet/experiment.json' with { type: 'json' }
import cabin from '../app/(admin)/admin/app/experiments/mountain-cabin/experiment.json' with { type: 'json' }
import grid from '../app/(admin)/admin/app/experiments/grid-study/experiment.json' with { type: 'json' }
import viewer from '../app/(admin)/admin/app/experiments/ooo-viewer/experiment.json' with { type: 'json' }

export const publicApps = [
  { manifest: planet, slug: 'my-little-planet' },
  { manifest: cabin, slug: 'mountain-cabin' },
  { manifest: grid, slug: 'grid-study' },
  { manifest: viewer, slug: 'ooo-viewer' },
].map(({ manifest, slug }) => ({
  slug,
  title: manifest.title,
  version: manifest.version,
  href: `/app/experiments/${slug}`,
}))

export function isPublicAppPath(pathname: string) {
  return pathname === '/app' || publicApps.some(app => app.href === pathname)
}
