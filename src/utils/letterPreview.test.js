import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatLetterPreview } from '../data/alternateLives.js'

test('formatLetterPreview truncates cleanly at word boundary without trailing punctuation fragments', () => {
  const result = formatLetterPreview({
    salutation: 'Hey Madhan,',
    body: 'We finally found a quiet way to blend our love for music, late nights, and storytelling into something lasting.',
  }, 48)

  assert.equal(result.salutation, 'Hey Madhan,')
  assert.ok(result.excerpt.startsWith('“'))
  assert.ok(result.excerpt.endsWith('…”'))
  assert.ok(!result.excerpt.includes('ble…'))
  assert.ok(!result.excerpt.includes(',…'))
})

test('formatLetterPreview separates salutation and removes duplicate inner greetings', () => {
  const first = formatLetterPreview({
    salutation: 'Hey Madhan — it\'s you.',
    body: 'Hey Madhan, You\'ve been carrying this quietly for years, and I wanted to tell you it mattered.',
  }, 120)
  assert.equal(first.salutation, 'Hey Madhan — it\'s you.')
  assert.equal(first.excerpt, '“You\'ve been carrying this quietly for years, and I wanted to tell you it mattered.”')

  const extracted = formatLetterPreview({
    salutation: '',
    body: 'Dear Madhan, Every small studio session taught us patience before the lights ever came on.',
  }, 120)
  assert.equal(extracted.salutation, 'Dear Madhan,')
  assert.equal(extracted.excerpt, '“Every small studio session taught us patience before the lights ever came on.”')
})

test('formatLetterPreview preserves non-English greetings and text cleanly', () => {
  const telugu = formatLetterPreview({
    salutation: 'మధన్,',
    body: 'ఈ దారిలో మనం నేర్చుకున్న ప్రతి పాఠం ఇప్పటికీ నీతోనే ఉంది.',
  }, 120)

  assert.equal(telugu.salutation, 'మధన్,')
  assert.equal(telugu.excerpt, '“ఈ దారిలో మనం నేర్చుకున్న ప్రతి పాఠం ఇప్పటికీ నీతోనే ఉంది.”')
})
