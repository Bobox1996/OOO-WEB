import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Box3, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { settings, layout, cardPosition, previewSwipe, wrap } from '../src/app/demo/console/settings.ts'

async function model(file) {
  const bytes = readFileSync(new URL('../public/console/models/' + file + '.glb', import.meta.url))
  const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '')
  gltf.scene.updateMatrixWorld(true)
  return gltf.scene
}

const body = await model('console')
const card = await model('cartridge')
const bounds = name => new Box3().setFromObject(body.getObjectByName(name), true)
const { slot, face, display } = settings
const viewports = [[1440,900],[1280,720],[1024,790],[844,390],[390,844],[375,667],[320,568],[768,1024],[800,832]]

test('phone preview distinguishes taps, photo swipes and cartridge swipes', () => {
  assert.equal(previewSwipe(0,0), null)
  assert.equal(previewSwipe(14,-24), null)
  assert.equal(previewSwipe(-62,-11), 'Right')
  assert.equal(previewSwipe(38,-6), 'Left')
  assert.equal(previewSwipe(12,-60), 'Down')
  assert.equal(previewSwipe(-42,73), 'Up')
})

test('display projection matches the Blender LCD and clears the front glass', () => {
  const lcd = bounds('LCD')
  const size = lcd.getSize(new Vector3())
  assert.ok(Math.abs(display.width-size.x) < .001)
  assert.ok(Math.abs(display.height-size.y) < .001)
  assert.ok(Math.abs(display.y-lcd.getCenter(new Vector3()).y) < .001)
  assert.ok(face.z > lcd.max.z && face.z - lcd.max.z < .005)
})

test('cartridge fits the right-hand slot and fully clears it before rotating', () => {
  const box = new Box3().setFromObject(card, true)
  const seated = box.clone().translate(new Vector3(slot.x, slot.y, 0))
  assert.ok(seated.min.x > bounds('Spine').max.x)
  assert.ok(seated.min.y > bounds('Lower').max.y)
  assert.ok(seated.max.y < bounds('Upper').min.y)
  assert.ok(seated.max.z < bounds('Unibody').min.z)
  assert.ok(seated.min.z > bounds('Slot_bed').max.z)
  assert.ok(seated.min.z > bounds('Bottom').max.z)
  assert.ok(seated.max.x - face.width/2 > .28)
  assert.ok(box.min.x + slot.clearance > face.width/2)
  const crank = body.getObjectByName('Crank')
  for (let i=0; i<32; i++) {
    crank.rotation.x = i*Math.PI/16
    assert.ok(bounds('Crank').max.y < seated.min.y)
  }
})

test('the housing and selected card stay in frame and neighbouring cartridges remain visible', () => {
  for (const [width,height] of viewports) {
    const l = layout(width,height)
    const {x,y,size} = cardPosition(l,0)
    const h = size * settings.rail.height / settings.rail.width
    // Allow for the grip at its widest projected point during a full turn.
    const crankRight = l.x + 5.06*l.unit
    assert.ok(x - size/2 > 0 && x + size/2 < width)
    assert.ok(y - h/2 > 0 && y + h/2 < height)
    assert.ok(l.x - face.width*l.unit/2 > 0 && crankRight < width)
    assert.ok(l.y - face.height*l.unit/2 > 0 && l.y + face.height*l.unit/2 < height)
    if (l.portrait) {
      assert.ok(y - h/2 > l.y + face.height*l.unit/2)
      assert.ok(size < width/2)
      const visible = width - (cardPosition(l,1).x - l.card/2)
      assert.ok(visible >= l.card * .45)
    } else {
      assert.ok(x - size/2 > crankRight)
      assert.ok(cardPosition(l,1).y < height)
    }
  }
  assert.equal(wrap(-1,34),33)
  assert.equal(wrap(103,34),1)
})

test('Team fills the viewport with the console, keeps the crank accessible and clears the rail', () => {
  const machine = body.clone()
  const crank = machine.getObjectByName('Crank')
  const grip = machine.getObjectByName('Grip')
  const projected = new Box3()
  const point = new Vector3()
  const distance = settings.camera.distance
  // Measure the actual mesh at the Team camera angle, including the grip's full arc.
  for (let i=0; i<16; i++) {
    crank.rotation.x = i * Math.PI / 8
    grip.rotation.x = -crank.rotation.x
    machine.updateMatrixWorld(true)
    machine.traverse(node => {
      if (!node.isMesh) return
      const vertices = node.geometry.attributes.position
      for (let j=0; j<vertices.count; j++) {
        point.fromBufferAttribute(vertices, j).applyMatrix4(node.matrixWorld)
        projected.expandByPoint(point.multiplyScalar(distance / (distance - point.z)))
      }
    })
  }
  const size = projected.getSize(new Vector3())
  for (const [width,height] of viewports) {
    const l = layout(width,height,1)
    assert.ok(l.unit >= layout(width,height).unit)
    assert.ok(size.x*l.unit > width*.95 || size.y*l.unit > height*.95)
    assert.equal(l.y, height/2)
    assert.ok(l.x + projected.min.x*l.unit > 0 && l.x + projected.max.x*l.unit < width)
    assert.ok(l.y - projected.max.y*l.unit > 0 && l.y - projected.min.y*l.unit < height)
    const card = cardPosition(l,0)
    if (l.portrait) assert.ok(card.y - card.size * settings.rail.height / settings.rail.width / 2 > height)
    else assert.ok(card.x - card.size/2 > width)
  }
})
