import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const component = new URL('../miniprogram_dist/image-waterfall/', import.meta.url)
const readComponent = (ext) => readFileSync(new URL(`image-waterfall.${ext}`, component), 'utf8')
const source = readComponent('js')

function applyPaths(target, patch) {
  for (const [path, value] of Object.entries(patch)) {
    const parts = path.replace(/\[(\d+)\]/g, '.$1').split('.')
    const key = parts.pop()
    const parent = parts.reduce((object, part) => object[part], target)
    parent[key] = structuredClone(value)
  }
}

function mount(code = source, props = {}) {
  let definition
  runInNewContext(code, { Component(value) { definition = value } })
  const patches = []
  const events = []
  const properties = Object.fromEntries(
    Object.entries(definition.properties).map(([name, prop]) => [name, structuredClone(prop.value)]),
  )
  const instance = {
    properties: { ...properties, ...props },
    data: structuredClone(definition.data),
    ...definition.methods,
    setData(patch) {
      patches.push(structuredClone(patch))
      applyPaths(this.data, patch)
    },
    triggerEvent(name, detail) { events.push({ name, detail }) },
  }
  const nested = definition.observers['list.**, resetToken']
  const observer = nested || definition.observers['list, resetToken']
  function update(patch) {
    applyPaths(instance.properties, patch)
    const { list, resetToken } = instance.properties
    if (nested || 'list' in patch || 'resetToken' in patch) observer.call(instance, list, resetToken)
    if ('columns' in patch || 'gap' in patch) definition.observers['columns, gap'].call(instance)
  }
  observer.call(instance, instance.properties.list, instance.properties.resetToken)
  return { instance, patches, events, update, nested: Boolean(nested) }
}

function cardAt(instance, sourceIndex) {
  for (const [ci, col] of instance.data.cols.entries()) {
    const index = col.list.findIndex((cell) => cell._wfId === sourceIndex)
    if (index >= 0) {
      const cell = col.list[index]
      return { cell, dataset: { ci, index, key: cell._wfKey, src: cell._src } }
    }
  }
  throw new Error(`Missing card ${sourceIndex}`)
}

const event = (dataset) => ({ currentTarget: { dataset } })
const fixture = (i) => ({
  src: `https://example.test/full/${i}.jpg`,
  thumb: `https://example.test/thumb/${i}.jpg`,
  title: `Photo ${i}`,
  description: `Long description ${i} `.repeat(20),
})

const { instance, patches, events, update, nested } = mount(source, { columns: 3 })
assert.equal(nested, true)
const duplicate = 'https://example.test/repeated.jpg'
update({ list: [fixture(0), duplicate] })
assert.equal(instance.data.cols.length, 3)
const first = cardAt(instance, 0)
instance.onLoad(event(first.dataset))
assert.equal(cardAt(instance, 0).cell._loaded, true)
let scrollTop = instance.data.scrollTop
update({ 'list[2]': duplicate, 'list[3]': fixture(3) })
assert.equal(instance.data.scrollTop, scrollTop)
const append = patches.at(-1)
assert.equal(Object.keys(append).filter((path) => /\.list\[/.test(path)).length, 2)
assert.equal(Object.keys(append).every((path) => /^cols\[\d+\]\.(list\[\d+\]|h)$/.test(path)), true)
assert.equal(JSON.stringify(append).includes('_raw'), false)
assert.equal(cardAt(instance, 0).cell._loaded, true)
instance.onTap(event(cardAt(instance, 2).dataset))
assert.equal(events.at(-1).name, 'itemtap')
assert.equal(events.at(-1).detail.item, duplicate)
assert.equal(events.at(-1).detail.index, 2)
instance.onTap(event(first.dataset))
assert.equal(events.at(-1).detail.item, instance.properties.list[0])
assert.equal(events.at(-1).detail.index, 0)

const primary = cardAt(instance, 3).dataset
instance.onError(event(primary))
const fallback = cardAt(instance, 3).dataset
assert.equal(fallback.src, fixture(3).thumb)
const pending = patches.length
instance.onLoad(event(primary))
instance.onError(event(primary))
assert.equal(patches.length, pending)
instance.onLoad(event(fallback))
assert.equal(cardAt(instance, 3).cell._loaded, true)
instance.onError(event(fallback))
assert.equal(patches.length, pending + 1)
instance.onError(event(cardAt(instance, 1).dataset))
assert.equal(cardAt(instance, 1).cell._loaded, true)

const old = cardAt(instance, 0).dataset
update({ list: [fixture(0), fixture(5), fixture(6), fixture(7)], resetToken: 1 })
assert.notEqual(instance.data.scrollTop, scrollTop)
assert.notEqual(cardAt(instance, 0).dataset.key, old.key)
const afterReset = patches.length
const eventCount = events.length
instance.onLoad(event(old))
instance.onError(event(old))
instance.onTap(event(old))
assert.equal(patches.length, afterReset)
assert.equal(events.length, eventCount)
instance.onError(event(cardAt(instance, 0).dataset))
instance.onError(event(cardAt(instance, 0).dataset))
assert.equal(cardAt(instance, 0).cell._loaded, true)

scrollTop = instance.data.scrollTop
update({ list: [fixture(6)] })
assert.notEqual(instance.data.scrollTop, scrollTop)
assert.deepEqual(instance.data.cols.flatMap((col) => col.list.map((cell) => cell._wfId)), [0])
const height = cardAt(instance, 0).cell._h
update({ columns: 1, gap: 30 })
assert.equal(instance.data.cols.length, 1)
assert.ok(cardAt(instance, 0).cell._h > height)
update({ list: [] })
assert.equal(instance.data.cols[0].list.length, 0)
instance.onLower()
assert.equal(events.at(-1).name, 'loadmore')

assert.match(readComponent('wxml'), /wx:key="_wfKey"/)
assert.match(readComponent('wxml'), /wx:key="\*this"/)
assert.match(readComponent('wxml'), /data-src="\{\{src\}\}"/)
assert.match(readComponent('wxss'), /\.wf-sk\.is-hide\s*\{[^}]*animation:\s*none/)

function measure(code) {
  const { instance, patches, update } = mount(code)
  let list = []
  let bytes = 0
  for (let page = 0; page < 20; page++) {
    const more = Array.from({ length: 40 }, (_, i) => fixture(page * 40 + i))
    list = list.concat(more)
    update({ list })
    bytes += Buffer.byteLength(JSON.stringify(patches.at(-1)))
  }
  const layout = instance.data.cols.map((col) => ({
    height: col.h,
    cards: col.list.map((cell) => [cell._wfId, cell._h, cell._src, cell._fallback, cell._title]),
  }))
  return { bytes, layout }
}

const current = measure(source)
assert.equal(current.layout.reduce((sum, col) => sum + col.cards.length, 0), 800)
console.log(`20 × 40 cards: ${current.bytes} bytes`)
if (process.argv[2]) {
  const baseline = measure(readFileSync(process.argv[2], 'utf8'))
  assert.deepEqual(current.layout, baseline.layout)
  assert.ok(current.bytes <= baseline.bytes / 10)
  console.log(`Baseline: ${baseline.bytes} bytes (${(baseline.bytes / current.bytes).toFixed(2)}×)`)
}
console.log('Waterfall regressions passed')
