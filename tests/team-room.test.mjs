import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import sharp from 'sharp'
import { categories, costume, distance, inLanguage, mod, names, orbit, preview, readLook } from '../src/components/team/roster.ts'

const { members, intro } = JSON.parse(readFileSync(new URL('../src/lib/drive-in-snapshot.json', import.meta.url)))
const assets = new URL('../public/team/', import.meta.url)

test('the seven portrait sculpts follow member IDs, independent of roster order', () => {
  for (const [i, m] of members.entries()) {
    const { model, initial } = costume(m.id)
    assert.equal(model, i)
    assert.equal(initial.length, 3)
    assert.ok(names(m)[0].startsWith(m.first_name))
    assert.ok(names(m)[1].length)
    assert.equal(readLook(m.id), initial)
  }
})

test('the original hairstyle, four accessories, and all 16 outfits are registered to the same camera', async () => {
  async function check(name, width, height) {
    const file = readFileSync(new URL(name + '.webp', assets))
    const info = await sharp(file).metadata()
    assert.deepEqual([info.width, info.height, info.hasAlpha], [width, height, true], name)
  }
  for (let i = 0; i < members.length; i++) {
    for (let j = 0; j <= 4; j++) await check(`face-${i}-${j}`, 600, 672)
  }
  for (const { key, items } of categories) {
    assert.equal(new Set(items).size, 4)
    for (let i = 0; i < items.length; i++) await check(key + '-' + i, 224, 224)
  }
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) await check(`look-${i}-${j}`, 600, 864)
  }
})

test('moving across the wrap point keeps one foreground subject and takes the short arc', () => {
  const count = members.length
  for (let cursor = -9; cursor < 10; cursor++) {
    assert.equal(distance(mod(cursor + 1, count), cursor, count), 1)
    assert.equal(distance(mod(cursor - 1, count), cursor, count), -1)
    for (let i = 0; i < count; i++) {
      const { x, size, depth } = orbit(i, cursor, count)
      if (i === mod(cursor, count)) assert.deepEqual([x, size, depth], [0, 1, 0])
      else assert.ok(Math.abs(x) <= 1 && size < 1 && depth > 0)
    }
  }
  assert.deepEqual(orbit(0, 0, 1), { x: 0, depth: 0, size: 1, opacity: 1 })
})

test('CMS copy is legible in either language, including short single-language profiles', () => {
  const english = inLanguage(intro, 'en')
  assert.match(preview(english, 'en'), /society\. Based/)
  assert.doesNotMatch(english, /在野实践/)
  assert.match(inLanguage(intro, 'zh'), /在野实践/)
  assert.equal(inLanguage('CEO', 'zh'), 'CEO')
  assert.equal(inLanguage(null, 'en'), '')
  assert.match(inLanguage(members[0].description, 'zh'), /^建筑设计师/)
})
