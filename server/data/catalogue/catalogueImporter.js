const {
  fetchBggGames,
} = require(
  '../../integrations/bgg/bggGames',
)

// -----------------------------------------------------------------------------
// Catalogue import configuration
// -----------------------------------------------------------------------------

const BGG_BATCH_SIZE = 20

// -----------------------------------------------------------------------------
// Catalogue importer
// -----------------------------------------------------------------------------


async function importCatalogue({
  ids,
  repository,
  fetchGamesImpl = fetchBggGames,
  importedAt = new Date().toISOString(),
}) {
  let importedCount = 0

  for (
    let start = 0;
    start < ids.length;
    start += BGG_BATCH_SIZE
  ) {
    const batchIds = ids.slice(
      start,
      start + BGG_BATCH_SIZE,
    )

    const batchNumber =
      start / BGG_BATCH_SIZE + 1

    let games

    try {
      games = await fetchGamesImpl(batchIds)
    } catch (cause) {
      const error = new Error(
        `Catalogue import failed at batch ${batchNumber}`,
        { cause },
      )

      error.failedBatchNumber = batchNumber
      error.importedCount = importedCount

      throw error
    }

    for (const game of games) {
      repository.upsertGame(game, {
        importedAt,
      })

      importedCount += 1
    }
  }
}




async function importCuratedCatalogue({
  repository,
  fetchGamesImpl,
  importedAt,
  curatedGames = require('./curatedGames.json'),
}) {
  // Get the BGG IDs for the games we want to import
  const ids = curatedGames.map(
    (game) => game.bggId,
  )

  // Match each game's metadata to its normalized ID
  const metadataByGameId = new Map(
    curatedGames
      .filter((game) => game.metadata !== undefined)
      .map((game) => [
        `game-${game.bggId}`,
        game.metadata,
      ]),
  )

  // Wrap the existing repository so metadata
  // is applied after each successful game import
  const curatedRepository = {
    upsertGame(game, options) {
      repository.upsertGame(game, options)

      const metadata = metadataByGameId.get(
        game.id,
      )

      if (metadata !== undefined) {
        repository.updateCatalogueEntry(
          game.id,
          metadata,
        )
      }
    },
  }

  // Reuse the existing batch importer
  return importCatalogue({
    ids,
    repository: curatedRepository,
    fetchGamesImpl,
    importedAt,
  })
}



// -----------------------------------------------------------------------------
// Module exports
// -----------------------------------------------------------------------------

module.exports = {
  importCatalogue,
  importCuratedCatalogue,
}