import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bodyOf, clashes, common, edited, type Form, NONE, open, rebased, without } from '../src/pages/product-form.ts'

const server: Form = { name: 'الف', slug: 'a', subtitle: '', description: '', gender: null, brandId: '', sizeSystemId: '', sizeGuideId: '', primaryCategoryId: 'c1', categoryIds: ['c1'], attributeIds: [], specs: [], seoTitle: '', seoDescription: '', searchExtra: '', sizeChecked: false }

test('a choice that was saved meanwhile is not undone by text that was typed before it', () => {
  const d = edited(NONE, server, { description: 'متن' }), later = { ...server, sizeChecked: true }
  assert.deepEqual(open(d, later), ['description']); assert.deepEqual(clashes(d, later), [])
  assert.equal(bodyOf({ ...later, ...d.v }, 3).sizeChecked, true)
})
test('only the same field, changed by two people, is a clash; one may decide to keep the own text', () => {
  const d = edited(NONE, server, { name: 'ب' }), later = { ...server, name: 'پ' }
  assert.deepEqual(clashes(d, { ...server, slug: 'z' }), []); assert.deepEqual(clashes(d, later), ['name'])
  const mine = rebased(d, later); assert.deepEqual(clashes(mine, later), []); assert.deepEqual(open(mine, later), ['name'])
  assert.deepEqual(clashes(d, { ...server, name: 'ب' }), [], 'both wrote the same')
})
test('typed back is no change; typed on while it was being sent stays', () => {
  assert.deepEqual(edited(edited(NONE, server, { name: 'ب' }), server, { name: 'الف' }), NONE)
  const sent = edited(NONE, server, { name: 'ب', subtitle: 'س' }), on = edited(sent, server, { name: 'بب' })
  assert.deepEqual(without(on, sent.v).v, { name: 'بب' })
})
test('the main category is one of the categories, empty boxes are null, and prices in common are found', () => {
  const b = bodyOf({ ...server, categoryIds: [], specs: [{ label: ' ', value: '' }, { label: 'جنس', value: 'نخ' }] }, 1)
  assert.deepEqual([b.categoryIds, b.subtitle, b.specs.length], [['c1'], null, 1])
  assert.deepEqual([common(['1', '1']), common(['1', '2']), common([])], ['1', undefined, undefined])
})
