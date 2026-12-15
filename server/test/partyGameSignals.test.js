
const test = require('node:test')
const assert = require('node:assert/strict')

const {
  scoreMood,
  scoreStyle,
  generateMatchReasons,
} = require('../services/recommendationEngine')

// Representative BGG characteristics for a
// drawing-based, humorous party game.
const drawingPartyGame = {
  mechanics: [
    'Drawing',
    'Paper-and-Pencil',
  ],
  categories: [
    'Humor',
    'Party Game',
    'Real-time',
  ],
}

test(
  'recognises drawing-based party games as strongly social',
  () => {
    assert.equal(
      scoreMood(drawingPartyGame, ['social']),
      1,
    )
  },
)

test(
  'recognises humorous party games as strongly chaotic',
  () => {
    assert.equal(
      scoreMood(drawingPartyGame, ['chaotic']),
      1,
    )
  },
)

test(
  'recognises drawing party games as talking and guessing',
  () => {
    assert.equal(
      scoreStyle(
        drawingPartyGame,
        ['talking-guessing'],
      ),
      1,
    )
  },
)

test(
  'recognises targeted clues as talking and guessing',
  () => {
    const game = {
      mechanics: ['Targeted Clues'],
      categories: ['Party Game'],
    }

    assert.equal(
      scoreStyle(game, ['talking-guessing']),
      1,
    )
  },
)

test(
  'drawing alone does not imply chaotic gameplay',
  () => {
    const game = {
      mechanics: ['Drawing'],
      categories: [],
    }

    assert.equal(
      scoreMood(game, ['chaotic']),
      0,
    )
  },
)

test(
  'uses singular player wording for solo recommendations',
  () => {
    const reasons = generateMatchReasons(
      {},
      {
        players: 1,
        time: 'no-preference',
        complexity: 'no-preference',
        mood: ['no-preference'],
        style: ['no-preference'],
      },
      {
        playerCount: 0.9,
        time: null,
        complexity: null,
        mood: null,
        style: null,
      },
    )

    assert.deepEqual(
      reasons,
      ['A strong fit for 1 player.'],
    )
  },
)
