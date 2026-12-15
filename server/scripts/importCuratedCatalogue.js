
require('dotenv').config()

const {
  openConfiguredCatalogueDatabase,
} = require('../data/catalogue/catalogueDatabase')

const {
  createCatalogueRepository,
} = require('../data/catalogue/catalogueRepository')

const {
  importCuratedCatalogue,
} = require('../data/catalogue/catalogueImporter')

const curatedGames = require(
  '../data/catalogue/curatedGames.json'
)

async function main() {
  const db = openConfiguredCatalogueDatabase()

  try {
    const repository = createCatalogueRepository({
      db,
    })

    const getGameCount = db.prepare(`
      SELECT COUNT(*) AS count FROM games
    `)

    console.log(
      'Games before import:',
      getGameCount.get().count,
    )

    // Import our curated list from BoardGameGeek.
    await importCuratedCatalogue({
      repository,
    })

    // Verify that all five games were saved.
    const findGame = db.prepare(`
      SELECT id, title
      FROM games
      WHERE id = ?
    `)

    console.log('\nImported catalogue:')

    for (const game of curatedGames) {
      const savedGame = findGame.get(
        `game-${game.bggId}`,
      )

      if (!savedGame) {
        throw new Error(
          `Game not imported: ${game.name}`,
        )
      }

      console.log(
        `${savedGame.title} (BGG ${game.bggId})`,
      )
    }

    console.log(
      '\nTotal games in database:',
      getGameCount.get().count,
    )
  } finally {
    db.close()
  }
}

main().catch((error) => {
  console.error(
    'Catalogue import failed:',
    error.message,
  )

  process.exitCode = 1
})
