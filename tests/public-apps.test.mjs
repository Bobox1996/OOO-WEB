import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { isPublicAppPath, publicApps } from '../src/lib/public-apps.ts'

test('visitors can open the picker and only the published studio apps', () => {
  assert.equal(isPublicAppPath('/app'), true)
  assert.deepEqual(publicApps.map(app => app.slug), ['my-little-planet', 'mountain-cabin', 'grid-study', 'ooo-viewer'])
  for (const app of publicApps) {
    const dir = new URL(`../src/app/(admin)/admin/app/experiments/${app.slug}/`, import.meta.url)
    const manifest = JSON.parse(readFileSync(new URL('experiment.json', dir), 'utf8'))
    assert.equal(app.title, manifest.title)
    assert.equal(app.href, `/app/experiments/${app.slug}`)
    assert.equal(isPublicAppPath(app.href), true)
    assert.equal(isPublicAppPath('/admin' + app.href), false)
    assert.equal(isPublicAppPath(app.href + '/settings'), false)
  }
})

test('private tools, admin pages and unlisted experiments stay out of the public picker', () => {
  for (const path of [
    '/admin/app', '/admin/app/template', '/admin/app/users', '/admin/app/assets',
    '/app/dashboard', '/app/design', '/app/history', '/app/generate', '/app/pattern',
    '/app/pixelizer', '/app/color-themer', '/app/experiments/draft', '/application',
  ]) assert.equal(isPublicAppPath(path), false, path)
})
