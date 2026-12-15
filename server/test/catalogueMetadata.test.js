
const test = require('node:test')
const assert = require('node:assert/strict')

// Load the new helper when a test runs.
// It doesn't exist yet — that's our RED stage.
function apply(options) {
  const {
    applyCuratedMetadata,
  } = require('../data/catalogue/catalogueMetadata')

  return applyCuratedMetadata(options)
}

test(
  'applies metadata without importing BGG games',
  () => {
    const updates = []

    const curatedGames = [
      {
        bggId: '30549',
        name: 'Pandemic',
        metadata: {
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
    ]

    const repository = {
      updateCatalogueEntry(gameId, metadata) {
        updates.push([gameId, metadata])
      },

      upsertGame() {
        throw new Error(
          'Metadata-only updates must not import games',
        )
      },
    }

    const count = apply({
      repository,
      curatedGames,
    })

    assert.equal(count, 2)

    assert.deepEqual(updates, [
      [
        'game-30549',
        { availabilityStatus: 'limited' },
      ],
      [
        'game-9209',
        { isIncluded: false },
      ],
    ])
  },
)

test(
  'skips games without metadata or with empty metadata',
  () => {
    const updates = []

    const count = apply({
      repository: {
        updateCatalogueEntry(gameId) {
          updates.push(gameId)
        },
      },
      curatedGames: [
        {
          bggId: '178900',
          name: 'Codenames',
        },
        {
          bggId: '306735',
          name: 'Under Falling Skies',
          metadata: {},
        },
      ],
    })

    assert.equal(count, 0)
    assert.deepEqual(updates, [])
  },
)

test(
  'rejects unsupported metadata fields before updating games',
  () => {
    const updates = []

    const curatedGames = [
      {
        bggId: '30549',
        name: 'Pandemic',
        metadata: {
          isIncluded: false,
        },
      },
      {
        bggId: '9209',
        name: 'Ticket to Ride',
        metadata: {
          madeUpField: 'something',
        },
      },
    ]

    assert.throws(
      () => apply({
        curatedGames,
        repository: {
          updateCatalogueEntry(gameId) {
            updates.push(gameId)
          },
        },
      }),
      /unsupported metadata field/i,
    )

    assert.deepEqual(updates, [])
  },
)

test(
  'reports an error if a game is missing from SQLite',
  () => {
    assert.throws(
      () => apply({
        curatedGames: [
          {
            bggId: '30549',
            name: 'Pandemic',
            metadata: {
              availabilityStatus: 'available',
            },
          },
        ],
        repository: {
          updateCatalogueEntry() {
            throw new Error(
              'Catalogue entry not found: game-30549',
            )
          },
        },
      }),
      /not found/i,
    )
  },
)
