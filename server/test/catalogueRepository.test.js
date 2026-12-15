const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {
  DatabaseSync,
} = require('node:sqlite')

const {
  createCatalogueRepository,
} = require(
  '../data/catalogue/catalogueRepository',
)

// -----------------------------------------------------------------------------
// Test helpers
// -----------------------------------------------------------------------------

const schema = fs.readFileSync(
  path.join(
    __dirname,
    '../data/catalogue/schema.sql',
  ),
  'utf8',
)

function createDatabase() {
  const db = new DatabaseSync(
    ':memory:',
  )

  db.exec(schema)

  return db
}

function createGame() {
  return {
    id: 'game-30549',

    source: {
      provider: 'boardgamegeek',
      externalId: '30549',
    },

    title: 'Pandemic',

    description:
      'Players work together to stop outbreaks.',

    yearPublished: 2008,

    images: {
      thumbnailUrl:
        'https://example.com/thumb.jpg',

      imageUrl:
        'https://example.com/image.jpg',
    },

    playerRange: {
      min: 2,
      max: 4,
    },

    playTime: {
      minMinutes: 45,
      maxMinutes: 45,
    },

    age: {
      publisherMinimum: 8,

      communityPoll: [
        {
          age: '10',
          votes: 100,
        },
      ],
    },

    complexity: {
      average: 2.39,
    },

    playerCountPoll: [
      {
        players: '3',
        bestVotes: 210,
        recommendedVotes: 80,
        notRecommendedVotes: 10,
      },
    ],

    mechanics: [
      'Cooperative Game',
      'Hand Management',
    ],

    categories: [
      'Medical',
    ],

    ratings: {
      bayesianAverage: 7.5,
      usersRated: 130000,
    },

    relationships: {
      baseGameIds: [],
    },

    content: {
      classification:
        'family-friendly',
    },

    availability: {
      region: 'AU',
      status: 'unknown',
      checkedAt: null,
},
  }
}

// -----------------------------------------------------------------------------
// Repository tests
// -----------------------------------------------------------------------------

test(
  'stores and reconstructs a normalized game',
  () => {
    const db = createDatabase()

    try {
      const repository =
        createCatalogueRepository({
          db,
        })

      const game = createGame()

      repository.upsertGame(game, {
        importedAt:
          '2026-10-09T00:00:00Z',
      })

      const games =
        repository.getIncludedGames()

      assert.deepEqual(
        games,
        [game],
      )
    } finally {
      db.close()
    }
  },
)

test(
  'preserves Shuffled content classification when a game is re-imported',
  () => {
    const db = createDatabase()

    try {
      const repository =
        createCatalogueRepository({
          db,
        })

      const game = createGame()

      repository.upsertGame(game, {
        importedAt:
          '2026-10-09T00:00:00Z',
      })

      db.prepare(`
        UPDATE catalogue_entries
        SET content_classification = ?
        WHERE game_id = ?
      `).run(
        'mature',
        game.id,
      )

      const updatedGame = {
        ...game,
        title:
          'Pandemic Updated',
      }

      repository.upsertGame(
        updatedGame,
        {
          importedAt:
            '2026-10-10T00:00:00Z',
        },
      )

      const games =
        repository.getIncludedGames()

      assert.equal(
        games[0].title,
        'Pandemic Updated',
      )

      assert.equal(
        games[0].content
          .classification,
        'mature',
      )
    } finally {
      db.close()
    }
  },
)

test(
  'returns Shuffled availability metadata with included games',
  () => {
    const db = createDatabase()

    try {
      const repository =
        createCatalogueRepository({
          db,
        })

      const game = createGame()

      repository.upsertGame(
        game,
        {
          importedAt:
            '2026-10-27T00:00:00Z',
        },
      )

      db.prepare(`
        UPDATE catalogue_entries
        SET
          availability_region = ?,
          availability_status = ?,
          availability_checked_at = ?
        WHERE game_id = ?
      `).run(
        'AU',
        'available',
        '2026-10-27T05:00:00Z',
        game.id,
      )

      const games =
        repository.getIncludedGames()

      assert.deepEqual(
        games[0].availability,
        {
          region: 'AU',
          status: 'available',
          checkedAt:
            '2026-10-27T05:00:00Z',
        },
      )
    } finally {
      db.close()
    }
  },
)


test(
  'allows a curated game to be excluded from the catalogue',
  () => {
    const db = createDatabase()

    try {
      const repository =
        createCatalogueRepository({ db })

      const game = createGame()

      repository.upsertGame(game, {
        importedAt: '2026-11-02T00:00:00Z',
      })

      // The game should initially be included.
      assert.equal(
        repository.getIncludedGames().length,
        1,
      )

      // Exclude the game through the repository.
      repository.updateCatalogueEntry(
        game.id,
        { isIncluded: false },
      )

      // The excluded game should no longer appear.
      assert.deepEqual(
        repository.getIncludedGames(),
        [],
      )
    } finally {
      db.close()
    }
  },
)


test(
  'allows a curated game content classification to be updated',
  () => {
    const db = createDatabase()

    try {
      const repository =
        createCatalogueRepository({ db })

      const game = createGame()

      repository.upsertGame(game, {
        importedAt: '2026-11-02T00:00:00Z',
      })

      // Initially family-friendly
      assert.equal(
        repository.getIncludedGames()[0]
          .content.classification,
        'family-friendly',
      )

      // Change the classification
      repository.updateCatalogueEntry(
        game.id,
        {
          contentClassification: 'mature',
        },
      )

      const updatedGame =
        repository.getIncludedGames()[0]

      assert.equal(
        updatedGame.content.classification,
        'mature',
      )

      // The game should still be included
      assert.equal(
        repository.getIncludedGames().length,
        1,
      )
    } finally {
      db.close()
    }
  },
)


test(
  'allows Australian availability metadata to be updated',
  () => {
    const db = createDatabase()

    try {
      const repository =
        createCatalogueRepository({ db })

      const game = createGame()

      repository.upsertGame(game, {
        importedAt: '2026-11-02T00:00:00Z',
      })

      // Availability begins as unknown
      assert.deepEqual(
        repository.getIncludedGames()[0].availability,
        {
          region: 'AU',
          status: 'unknown',
          checkedAt: null,
        },
      )

      // Record verified Australian availability
      repository.updateCatalogueEntry(
        game.id,
        {
          availabilityStatus: 'available',
          availabilityCheckedAt:
            '2026-11-02T10:00:00Z',
        },
      )

      const updatedGame =
        repository.getIncludedGames()[0]

      assert.deepEqual(
        updatedGame.availability,
        {
          region: 'AU',
          status: 'available',
          checkedAt: '2026-11-02T10:00:00Z',
        },
      )

      // Content classification remains unchanged
      assert.equal(
        updatedGame.content.classification,
        'family-friendly',
      )
    } finally {
      db.close()
    }
  },
)



test(
  'updates multiple catalogue metadata fields together',
  () => {
    const db = createDatabase()

    try {
      const repository = createCatalogueRepository({ db })
      const game = createGame()

      repository.upsertGame(game, {
        importedAt: '2026-11-02T00:00:00Z',
      })

      repository.updateCatalogueEntry(game.id, {
        isIncluded: false,
        contentClassification: 'mature',
        availabilityStatus: 'limited',
        availabilityCheckedAt: '2026-11-02T10:00:00Z',
      })

      const entry = db.prepare(`
        SELECT * FROM catalogue_entries
        WHERE game_id = ?
      `).get(game.id)

      assert.equal(entry.is_included, 0)
      assert.equal(entry.content_classification, 'mature')
      assert.equal(entry.availability_status, 'limited')
      assert.equal(
        entry.availability_checked_at,
        '2026-11-02T10:00:00Z',
      )
    } finally {
      db.close()
    }
  },
)

test(
  'rejects invalid availability metadata without changing the game',
  () => {
    const db = createDatabase()

    try {
      const repository = createCatalogueRepository({ db })
      const game = createGame()

      repository.upsertGame(game, {
        importedAt: '2026-11-02T00:00:00Z',
      })

      assert.throws(() => {
        repository.updateCatalogueEntry(game.id, {
          isIncluded: false,
          availabilityStatus: 'in-stock-somewhere',
        })
      }, TypeError)

      assert.throws(() => {
        repository.updateCatalogueEntry(game.id, {
          availabilityCheckedAt: 'not-a-date',
        })
      }, TypeError)

      const savedGame = repository.getIncludedGames()[0]

      assert.equal(savedGame.availability.status, 'unknown')
      assert.equal(savedGame.availability.checkedAt, null)
      assert.equal(repository.getIncludedGames().length, 1)
    } finally {
      db.close()
    }
  },
)

test(
  'preserves curated metadata when BGG data is reimported',
  () => {
    const db = createDatabase()

    try {
      const repository = createCatalogueRepository({ db })
      const game = createGame()

      repository.upsertGame(game, {
        importedAt: '2026-11-02T00:00:00Z',
      })

      repository.updateCatalogueEntry(game.id, {
        isIncluded: false,
        contentClassification: 'mature',
        availabilityStatus: 'available',
        availabilityCheckedAt: '2026-11-02T10:00:00Z',
      })

      repository.upsertGame(
        {
          ...game,
          title: 'Updated BGG Title',
        },
        {
          importedAt: '2026-11-03T00:00:00Z',
        },
      )

      const entry = db.prepare(`
        SELECT * FROM catalogue_entries
        WHERE game_id = ?
      `).get(game.id)

      const storedGame = db.prepare(`
        SELECT title FROM games
        WHERE id = ?
      `).get(game.id)

      assert.equal(storedGame.title, 'Updated BGG Title')
      assert.equal(entry.is_included, 0)
      assert.equal(entry.content_classification, 'mature')
      assert.equal(entry.availability_status, 'available')
      assert.equal(
        entry.availability_checked_at,
        '2026-11-02T10:00:00Z',
      )
    } finally {
      db.close()
    }
  },
)

test(
  'rejects updates to catalogue entries that do not exist',
  () => {
    const db = createDatabase()

    try {
      const repository = createCatalogueRepository({ db })

      assert.throws(
        () => repository.updateCatalogueEntry(
          'game-does-not-exist',
          { availabilityStatus: 'available' },
        ),
        /not found/i,
      )
    } finally {
      db.close()
    }
  },
)
