
const test = require('node:test')
const assert = require('node:assert/strict')

const {
  generateMatchReasons,
} = require('../services/recommendationEngine')

const partyAnswers = {
  players: 6,
  time: 'up-to-30',
  complexity: 'light',
  mood: ['social', 'chaotic'],
  style: ['talking-guessing', 'quick-simple'],
}

const strongScores = {
  playerCount: 0.8,
  time: 1,
  complexity: 1,
  mood: 1,
  style: 1,
}

test('explains drawing and humour in a party game', () => {
  const game = {
    mechanics: ['Drawing', 'Paper-and-Pencil'],
    categories: ['Humor', 'Party Game'],
  }

  const reasons = generateMatchReasons(
    game,
    partyAnswers,
    strongScores,
  )

  assert.ok(
    reasons.some(reason => /drawing/i.test(reason)),
    'Explanation should mention drawing',
  )

  assert.ok(
    reasons.some(reason => /humou?r|funny/i.test(reason)),
    'Explanation should mention humour',
  )
})

test('explains clue-giving in a guessing game', () => {
  const game = {
    mechanics: ['Targeted Clues', 'Team-Based Game'],
    categories: ['Party Game'],
  }

  const reasons = generateMatchReasons(
    game,
    partyAnswers,
    strongScores,
  )

  assert.ok(
    reasons.some(reason => /clue/i.test(reason)),
    'Explanation should mention clue-giving',
  )
})

test('does not invent unsupported gameplay features', () => {
  const game = {
    mechanics: ['Set Collection'],
    categories: ['Card Game'],
  }

  const reasons = generateMatchReasons(
    game,
    partyAnswers,
    strongScores,
  )

  assert.ok(
    reasons.every(
      reason => !/drawing|humou?r|clue/i.test(reason),
    ),
  )
})
