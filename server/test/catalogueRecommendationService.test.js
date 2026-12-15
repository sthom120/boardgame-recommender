
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const {
  openCatalogueDatabase,
} = require('../data/catalogue/catalogueDatabase')

// This module does not exist yet.
const {
  createCatalogueRecommendationService,
} = require('../services/catalogueRecommendationService')

// Create a temporary SQLite database for each test.
function createTestCatalogue(t) {
  const directory = fs.mkdtempSync(
    path.join(os.tmpdir(), 'shuffled-live-'),
  )

  t.after(() => {
    fs.rmSync(directory, {
      recursive: true,
      force: true,
    })
  })

  const databasePath = path.join(
    directory,
    'catalogue.sqlite',
  )

  const db = openCatalogueDatabase({
    databasePath,
  })

  try {
    const insertGame = db.prepare(`
      INSERT INTO games (
        id,
        source_provider,
        source_external_id,
        title
      )
      VALUES (?, ?, ?, ?)
    `)

    const insertEntry = db.prepare(`
      INSERT INTO catalogue_entries (
        game_id,
        imported_at,
        content_classification,
        availability_status,
        is_included
      )
      VALUES (?, ?, ?, ?, ?)
    `)

    insertGame.run(
      'game-30549',
      'boardgamegeek',
      '30549',
      'Pandemic',
    )

    insertEntry.run(
      'game-30549',
      '2026-12-15T00:00:00Z',
      'family-friendly',
      'available',
      1,
    )

    insertGame.run(
      'game-163412',
      'boardgamegeek',
      '163412',
      'Patchwork',
    )

    insertEntry.run(
      'game-163412',
      '2026-12-15T00:00:00Z',
      'family-friendly',
      'unknown',
      0,
    )
  } finally {
    db.close()
  }

  return databasePath
}

test(
  'passes included SQLite games to the recommendation engine',
  async (t) => {
    const databasePath = createTestCatalogue(t)
    const answers = { players: 2 }

    const {
      recommendationService,
      close,
    } = createCatalogueRecommendationService({
      databasePath,
      recommendGamesImpl: (games, receivedAnswers) => ({
        games,
        receivedAnswers,
      }),
    })

    try {
      const result =
        await recommendationService.getRecommendations(
          answers,
        )

      assert.deepEqual(
        result.games.map((game) => game.title),
        ['Pandemic'],
      )

      assert.equal(
        result.games[0].content.classification,
        'family-friendly',
      )

      assert.equal(
        result.games[0].availability.status,
        'available',
      )

      assert.equal(
        result.receivedAnswers,
        answers,
      )
    } finally {
      close()
    }
  },
)

test(
  'reads catalogue changes on the next recommendation request',
  async (t) => {
    const databasePath = createTestCatalogue(t)

    const {
      recommendationService,
      close,
    } = createCatalogueRecommendationService({
      databasePath,
      recommendGamesImpl: (games) =>
        games.map((game) => game.title),
    })

    try {
      assert.deepEqual(
        await recommendationService.getRecommendations({}),
        ['Pandemic'],
      )

      const db = openCatalogueDatabase({
        databasePath,
      })

      try {
        db.exec(`
          UPDATE catalogue_entries
          SET is_included = 0
          WHERE game_id = 'game-30549';

          UPDATE catalogue_entries
          SET is_included = 1
          WHERE game_id = 'game-163412';
        `)
      } finally {
        db.close()
      }

      assert.deepEqual(
        await recommendationService.getRecommendations({}),
        ['Patchwork'],
      )
    } finally {
      close()
    }
  },
)

test(
  'refuses to create a missing production catalogue',
  (t) => {
    const directory = fs.mkdtempSync(
      path.join(os.tmpdir(), 'shuffled-missing-live-'),
    )

    t.after(() => {
      fs.rmSync(directory, {
        recursive: true,
        force: true,
      })
    })

    const databasePath = path.join(
      directory,
      'missing.sqlite',
    )

    assert.throws(
      () => createCatalogueRecommendationService({
        databasePath,
      }),
      /database.*does not exist/i,
    )

    assert.equal(
      fs.existsSync(databasePath),
      false,
    )
  },
)
