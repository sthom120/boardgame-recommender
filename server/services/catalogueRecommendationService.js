
const fs = require('node:fs')

const {
  getCatalogueDatabasePath,
} = require('../config/catalogueConfig')

const {
  openCatalogueDatabase,
} = require('../data/catalogue/catalogueDatabase')

const {
  createCatalogueRepository,
} = require('../data/catalogue/catalogueRepository')

const {
  createCatalogueGameDataSource,
} = require('../data/catalogueGameDataSource')

const {
  createRecommendationService,
} = require('./recommendationService')

// -----------------------------------------------------------------------------
// Create a recommendation service using SQLite
// -----------------------------------------------------------------------------

function createCatalogueRecommendationService({
  databasePath = getCatalogueDatabasePath(),
  recommendGamesImpl,
} = {}) {
  // Do not accidentally create an empty catalogue.
  if (
    !fs.existsSync(databasePath) ||
    !fs.statSync(databasePath).isFile()
  ) {
    throw new Error(
      `Catalogue database does not exist: ${databasePath}`,
    )
  }

  // Open the existing SQLite database.
  const db = openCatalogueDatabase({
    databasePath,
  })

  try {
    // Create the repository that reads saved games.
    const repository = createCatalogueRepository({
      db,
    })

    // Adapt the repository to our existing
    // game data source interface.
    const gameDataSource =
      createCatalogueGameDataSource({
        repository,
      })

    // Reuse the existing recommendation engine.
    const recommendationService =
      createRecommendationService({
        gameDataSource,
        recommendGamesImpl,
      })

    return {
      recommendationService,

      // Allow the database connection to be closed.
      close() {
        db.close()
      },
    }
  } catch (error) {
    db.close()
    throw error
  }
}

module.exports = {
  createCatalogueRecommendationService,
}
