import test from 'node:test'
import assert from 'node:assert/strict'
import { addMuseumEditions, createGenerationRequestKey, getMuseumDisplayTitle } from './museumHistory.js'

test('legacy prompt titles receive a concise poetic title', () => {
  const story = 'I wanted to become a filmmaker and tell stories.'
  const title = getMuseumDisplayTitle(story, story)
  assert.notEqual(title.toLowerCase(), story.toLowerCase())
  assert.ok(title.split(' ').length >= 3)
})

test('duplicate prompts receive distinct edition numbers', () => {
  const result = addMuseumEditions([
    { id: 'new', story: 'same dream' },
    { id: 'old', story: 'same dream' },
    { id: 'other', story: 'another dream' },
  ])
  assert.deepEqual(result.map((museum) => museum.edition), [1, 2, null])
})

test('separate submissions receive fresh generation request keys', () => {
  assert.notEqual(createGenerationRequestKey(), createGenerationRequestKey())
})
