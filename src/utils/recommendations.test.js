import assert from 'node:assert/strict'
import test from 'node:test'
import { buildPersonalizedRecommendations } from './recommendations.js'

test('buildPersonalizedRecommendations returns empty list when user has no saved museums so default prompts display', () => {
  const recs = buildPersonalizedRecommendations({ savedMuseums: [], savedActions: [], limit: 4 })
  assert.deepEqual(recs, [])
})

test('buildPersonalizedRecommendations ranks unseen domains first with clear reason tags based on history', () => {
  const recs = buildPersonalizedRecommendations({
    savedMuseums: [
      { id: 'm1', story: 'I always dreamed of traveling the world and living abroad.' },
      { id: 'm2', story: 'I wanted to start a small design company with friends.' },
    ],
    savedActions: [
      { id: 'a1', title: 'Record a guitar song in a small studio this weekend', completed: false },
    ],
    limit: 7,
  })

  assert.equal(recs.length, 7)
  assert.equal(new Set(recs.slice(0, 4).map((item) => item.reason)).size, 4)
  assert.ok(recs.slice(4).every((item) => item.reason.startsWith('Deepen your')))
  assert.ok(recs.some((item) => item.domain === 'director' && item.reason.includes('fresh point of view')))
  assert.ok(recs.some((item) => item.domain === 'musician' && item.reason.includes('Deepen your Musician')))
})
