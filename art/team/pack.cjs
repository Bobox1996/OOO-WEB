// Run from the project root after rendering studio.py.
const fs = require('node:fs/promises')
const sharp = require('sharp')

async function pack(name, icon = false) {
  const input = sharp('build/team/' + name + '.png')
  if (icon) input.resize(224, 224, { fit: 'contain', background: '#00000000' })
  await input.webp({ quality: icon ? 88 : 92, effort: 5 }).toFile('public/team/' + name + '.webp')
}

async function main() {
  await fs.mkdir('public/team', { recursive: true })
  for (let i = 0; i < 7; i++) {
    for (let j = 0; j < 5; j++) await pack('face-' + i + '-' + j)
  }
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) await pack('look-' + i + '-' + j)
    for (const part of ['hat', 'top', 'bottom']) await pack(part + '-' + i, true)
  }
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
