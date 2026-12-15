
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const {
  openCatalogueDatabase,
} = require('../data/catalogue/catalogueDatabase')

// Load the script when each test runs.
// It does not exist yet.
function runUpdate(options) {
  const {
    runCatalogueMetadataUpdate,
  } = require('../scripts/applyCatalogueMetadata')

  return runCatalogueMetadataUpdate(options)
}

// Create a temporary catalogue with two games.
function withTestCatalogue(callback) {
  const directory = fs.mkdtempSync(
    path.join(os.tmpdir(), 'shuffled-metadata-'),
  )

  const databasePath = path.join(
    directory,
    'catalogue.sqlite',
  )

  try {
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
          imported_at
        )
        VALUES (?, ?)
      `)

      for (const id of ['30549', '9209']) {
        insertGame.run(
          `game-${id}`,
          'boardgamegeek',
          id,
          `Stored game ${id}`,
        )

        insertEntry.run(
          `game-${id}`,
          '2026-11-02T00:00:00Z',
        )
      }
    } finally {
      db.close()
    }

    return callback(databasePath)
  } finally {
    fs.rmSync(directory, {
      recursive: true,
      force: true,
    })
  }
}

test(
  'updates existing SQLite metadata without reimporting games',
  () => {
    withTestCatalogue((databasePath) => {
      const count = runUpdate({
        databasePath,
        curatedGames: [
          {
            bggId: '30549',
            name: 'Pandemic',
            metadata: {
              contentClassification: 'mature',
              availabilityStatus: 'limited',
            },
          },
          {
            bggId: '9209',
            name: 'Ticket to Ride',
            metadata: {
              isIncluded: false,
            },
          },
        ],
      })

      assert.equal(count, 2)

      const db = openCatalogueDatabase({
        databasePath,
      })

      try {
        const first = db.prepare(`
          SELECT *
          FROM catalogue_entries
          WHERE game_id = 'game-30549'
        `).get()

        const second = db.prepare(`
          SELECT *
          FROM catalogue_entries
          WHERE game_id = 'game-9209'
        `).get()

        const storedGame = db.prepare(`
          SELECT title
          FROM games
          WHERE id = 'game-30549'
        `).get()

        assert.equal(
          first.content_classification,
          'mature',
        )
        assert.equal(
          first.availability_status,
          'limited',
        )
        assert.equal(second.is_included, 0)

        // Original BGG information remains untouched.
        assert.equal(
          storedGame.title,
          'Stored game 30549',
        )
      } finally {
        db.close()
      }
    })
  },
)

test(
  'rolls back every update when metadata is invalid',
  () => {
    withTestCatalogue((databasePath) => {
      assert.throws(
        () => runUpdate({
          databasePath,
          curatedGames: [
            {
              bggId: '30549',
              metadata: {
                isIncluded: false,
              },
            },
            {
              bggId: '9209',
              metadata: {
                availabilityStatus: 'invalid-status',
              },
            },
          ],
        }),
        /invalid availability status/i,
      )

      const db = openCatalogueDatabase({
        databasePath,
      })

      try {
        const entry = db.prepare(`
          SELECT is_included
          FROM catalogue_entries
          WHERE game_id = 'game-30549'
        `).get()

        // The first update must also be undone.
        assert.equal(entry.is_included, 1)
      } finally {
        db.close()
      }
    })
  },
)

test(
  'rolls back changes if a catalogue entry is missing',
  () => {
    withTestCatalogue((databasePath) => {
      assert.throws(
        () => runUpdate({
          databasePath,
          curatedGames: [
            {
              bggId: '30549',
              metadata: {
                isIncluded: false,
              },
            },
            {
              bggId: '99999',
              metadata: {
                availabilityStatus: 'available',
              },
            },
          ],
        }),
        /not found/i,
      )

      const db = openCatalogueDatabase({
        databasePath,
      })

      try {
        const entry = db.prepare(`
          SELECT is_included
          FROM catalogue_entries
          WHERE game_id = 'game-30549'
        `).get()

        assert.equal(entry.is_included, 1)
      } finally {
        db.close()
      }
    })
  },
)

test(
  'refuses to create a new database during a metadata update',
  () => {
    const directory = fs.mkdtempSync(
      path.join(os.tmpdir(), 'shuffled-missing-'),
    )

    const databasePath = path.join(
      directory,
      'nonexistent.sqlite',
    )

    try {
      assert.throws(
        () => runUpdate({
          databasePath,
          curatedGames: [],
        }),
        /database.*not found|does not exist/i,
      )

      assert.equal(
        fs.existsSync(databasePath),
        false,
      )
    } finally {
      fs.rmSync(directory, {
        recursive: true,
        force: true,
      })
    }
  },
)
