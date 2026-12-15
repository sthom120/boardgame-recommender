const fs = require("node:fs");

const { getCatalogueDatabasePath } = require("../config/catalogueConfig");

const {
  openCatalogueDatabase,
} = require("../data/catalogue/catalogueDatabase");

const {
  createCatalogueRepository,
} = require("../data/catalogue/catalogueRepository");

const { applyCuratedMetadata } = require("../data/catalogue/catalogueMetadata");

// -----------------------------------------------------------------------------
// Apply curated metadata to an existing SQLite catalogue
// -----------------------------------------------------------------------------

function runCatalogueMetadataUpdate({
  databasePath = getCatalogueDatabasePath(),
  curatedGames = require("../data/catalogue/curatedGames.json"),
} = {}) {
  // Never create a new database accidentally.
  if (!fs.existsSync(databasePath) || !fs.statSync(databasePath).isFile()) {
    throw new Error(`Catalogue database does not exist: ${databasePath}`);
  }

  const db = openCatalogueDatabase({
    databasePath,
  });

  try {
    const repository = createCatalogueRepository({
      db,
    });

    // Start one transaction for the entire batch.
    db.exec("BEGIN IMMEDIATE");

    try {
      const updatedCount = applyCuratedMetadata({
        repository,
        curatedGames,
      });

      // Save everything only if every update succeeds.
      db.exec("COMMIT");

      return updatedCount;
    } catch (error) {
      // Undo all changes if anything goes wrong.
      db.exec("ROLLBACK");

      throw error;
    }
  } finally {
    // Always close the database connection.
    db.close();
  }
}

// -----------------------------------------------------------------------------
// Allow this file to be run directly from the terminal
// -----------------------------------------------------------------------------

if (require.main === module) {
  try {
    const updatedCount = runCatalogueMetadataUpdate();

    console.log(`Successfully updated ${updatedCount} catalogue entries.`);
  } catch (error) {
    console.error("Catalogue metadata update failed:", error.message);

    process.exitCode = 1;
  }
}

// -----------------------------------------------------------------------------
// Exports for testing
// -----------------------------------------------------------------------------

module.exports = {
  runCatalogueMetadataUpdate,
};
