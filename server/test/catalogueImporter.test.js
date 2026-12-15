const test = require('node:test')
const assert = require('node:assert/strict')

const {
  importCatalogue,
} = require(
  '../data/catalogue/catalogueImporter',
)

// -----------------------------------------------------------------------------
// Catalogue importer
// -----------------------------------------------------------------------------

test(
  'imports BGG games in batches of no more than twenty',
  async () => {
    const ids = Array.from(
      {
        length: 45,
      },
      (_, index) =>
        String(index + 1),
    )

    const requestedBatches = []
    const importedGames = []

    const fetchGamesImpl =
      async (batchIds) => {
        requestedBatches.push(
          batchIds,
        )

        return batchIds.map(
          (id) => ({
            id: `game-${id}`,
          }),
        )
      }

    const repository = {
      upsertGame(
        game,
        {
          importedAt,
        },
      ) {
        importedGames.push({
          game,
          importedAt,
        })
      },
    }

    await importCatalogue({
      ids,
      repository,
      fetchGamesImpl,
      importedAt:
        '2026-10-27T00:00:00Z',
    })

    assert.deepEqual(
      requestedBatches.map(
        (batch) => batch.length,
      ),
      [
        20,
        20,
        5,
      ],
    )

    assert.equal(
      importedGames.length,
      45,
    )

    assert.equal(
      importedGames[0]
        .importedAt,
      '2026-10-27T00:00:00Z',
    )

    assert.equal(
      importedGames[44]
        .game.id,
      'game-45',
    )
  },
)

test(
  'fetches BGG batches sequentially',
  async () => {
    const ids = Array.from(
      {
        length: 25,
      },
      (_, index) =>
        String(index + 1),
    )

    let activeRequests = 0
    let maximumActiveRequests = 0

    const fetchGamesImpl =
      async (batchIds) => {
        activeRequests += 1

        maximumActiveRequests =
          Math.max(
            maximumActiveRequests,
            activeRequests,
          )

        await new Promise(
          (resolve) =>
            setTimeout(
              resolve,
              10,
            ),
        )

        activeRequests -= 1

        return batchIds.map(
          (id) => ({
            id: `game-${id}`,
          }),
        )
      }

    const repository = {
      upsertGame() {},
    }

    await importCatalogue({
      ids,
      repository,
      fetchGamesImpl,
      importedAt:
        '2026-10-27T00:00:00Z',
    })

    assert.equal(
      maximumActiveRequests,
      1,
    )
  },
)


test(
  'reports a failed batch while preserving earlier imports',
  async () => {
    const ids = Array.from(
      { length: 45 },
      (_, index) => String(index + 1),
    )

    const importedIds = []
    const requestedBatches = []
    const originalError = new Error('BGG unavailable')

    const fetchGamesImpl = async (batchIds) => {
      requestedBatches.push(batchIds)

      if (requestedBatches.length === 2) {
        throw originalError
      }

      return batchIds.map((id) => ({
        id: `game-${id}`,
      }))
    }

    const repository = {
      upsertGame(game) {
        importedIds.push(game.id)
      },
    }

    await assert.rejects(
      importCatalogue({
        ids,
        repository,
        fetchGamesImpl,
      }),
      (error) => {
        assert.equal(error.failedBatchNumber, 2)
        assert.equal(error.importedCount, 20)
        assert.equal(error.cause, originalError)
        return true
      },
    )

    assert.equal(importedIds.length, 20)

    assert.deepEqual(
      requestedBatches.map((batch) => batch.length),
      [20, 20],
    )
  },
)


test(
  'imports games from the curated catalogue list',
  async () => {
    const {
      importCuratedCatalogue,
    } = require('../data/catalogue/catalogueImporter')

    const curatedGames = require(
      '../data/catalogue/curatedGames.json'
    )

    const requestedBatches = []
    const importedIds = []

    const fetchGamesImpl = async (ids) => {
      requestedBatches.push([...ids])

      return ids.map((id) => ({
        id: `game-${id}`,
      }))
    }

    const repository = {
      upsertGame(game) {
        importedIds.push(game.id)
      },
    }

    await importCuratedCatalogue({
      repository,
      fetchGamesImpl,
      importedAt: '2026-10-29T00:00:00Z',
    })

    const expectedIds = curatedGames.map(
      (game) => game.bggId
    )

    assert.deepEqual(
      requestedBatches,
      [expectedIds],
    )

    assert.deepEqual(
      importedIds,
      expectedIds.map((id) => `game-${id}`),
    )
  },
)


test(
  'applies curated metadata after importing a BGG game',
  async () => {
    const {
      importCuratedCatalogue,
    } = require('../data/catalogue/catalogueImporter')

    const calls = []

    const curatedGames = [
      {
        bggId: '30549',
        name: 'Pandemic',
        metadata: {
          isIncluded: false,
          contentClassification: 'mature',
          availabilityStatus: 'limited',
          availabilityCheckedAt: '2026-11-02T10:00:00Z',
        },
      },
    ]

    await importCuratedCatalogue({
      curatedGames,
      repository: {
        upsertGame(game) {
          calls.push(['import', game.id])
        },

        updateCatalogueEntry(gameId, metadata) {
          calls.push(['update', gameId, metadata])
        },
      },
      fetchGamesImpl: async (ids) =>
        ids.map((id) => ({ id: `game-${id}` })),
      importedAt: '2026-11-02T00:00:00Z',
    })

    assert.deepEqual(calls, [
      ['import', 'game-30549'],
      [
        'update',
        'game-30549',
        curatedGames[0].metadata,
      ],
    ])
  },
)

test(
  'imports curated games without requiring metadata',
  async () => {
    const {
      importCuratedCatalogue,
    } = require('../data/catalogue/catalogueImporter')

    const importedIds = []
    const updatedIds = []

    await importCuratedCatalogue({
      curatedGames: [
        { bggId: '178900', name: 'Codenames' },
        { bggId: '9209', name: 'Ticket to Ride' },
      ],
      repository: {
        upsertGame(game) {
          importedIds.push(game.id)
        },

        updateCatalogueEntry(gameId) {
          updatedIds.push(gameId)
        },
      },
      fetchGamesImpl: async (ids) =>
        ids.map((id) => ({ id: `game-${id}` })),
      importedAt: '2026-11-02T00:00:00Z',
    })

    assert.deepEqual(importedIds, [
      'game-178900',
      'game-9209',
    ])

    assert.deepEqual(updatedIds, [])
  },
)

test(
  'reports errors when curated metadata cannot be applied',
  async () => {
    const {
      importCuratedCatalogue,
    } = require('../data/catalogue/catalogueImporter')

    const originalError = new TypeError(
      'Invalid availability status',
    )

    await assert.rejects(
      importCuratedCatalogue({
        curatedGames: [
          {
            bggId: '30549',
            name: 'Pandemic',
            metadata: {
              availabilityStatus: 'invalid-status',
            },
          },
        ],
        repository: {
          upsertGame() {},

          updateCatalogueEntry() {
            throw originalError
          },
        },
        fetchGamesImpl: async (ids) =>
          ids.map((id) => ({ id: `game-${id}` })),
        importedAt: '2026-11-02T00:00:00Z',
      }),
      (error) => error === originalError,
    )
  },
)
