
const fs = require('node:fs')
const path = require('node:path')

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
  applyCuratedMetadata,
} = require('../data/catalogue/catalogueMetadata')

// Read the current values for a catalogue entry.
function readMetadata(db, gameId) {
  const row = db.prepare(`
    SELECT
      is_included,
      content_classification,
      availability_status,
      availability_checked_at
    FROM catalogue_entries
    WHERE game_id = ?
  `).get(gameId)

  if (!row) {
    return null
  }

  return {
    isIncluded: row.is_included === 1,
    contentClassification: row.content_classification,
    availabilityStatus: row.availability_status,
    availabilityCheckedAt: row.availability_checked_at,
  }
}

// Find a backup filename that won't overwrite anything.
function getBackupPath(databasePath, requestedPath) {
  if (
    requestedPath !== undefined &&
    (
      typeof requestedPath !== 'string' ||
      requestedPath.trim() === ''
    )
  ) {
    throw new TypeError('Invalid backup path')
  }

  let destination =
    requestedPath ?? `${databasePath}.backup.sqlite`

  if (requestedPath === undefined) {
    let number = 1

    while (fs.existsSync(destination)) {
      destination =
        `${databasePath}.${number}.backup.sqlite`

      number += 1
    }
  }

  if (path.resolve(destination) === path.resolve(databasePath)) {
    throw new Error(
      'Backup path cannot be the original database',
    )
  }

  if (fs.existsSync(destination)) {
    throw new Error(
      `Backup already exists: ${destination}`,
    )
  }

  return destination
}

// -----------------------------------------------------------------------------
// Update catalogue metadata safely
// -----------------------------------------------------------------------------

function runCatalogueMetadataUpdate({
  databasePath = getCatalogueDatabasePath(),
  curatedGames = require('../data/catalogue/curatedGames.json'),
  dryRun = false,
  backupPath,
} = {}) {
  // Never create a database accidentally.
  if (
    !fs.existsSync(databasePath) ||
    !fs.statSync(databasePath).isFile()
  ) {
    throw new Error(
      `Catalogue database does not exist: ${databasePath}`,
    )
  }

  const db = openCatalogueDatabase({
    databasePath,
  })

  try {
    const repository = createCatalogueRepository({
      db,
    })

    if (!dryRun) {
      const destination = getBackupPath(
        databasePath,
        backupPath,
      )

      // SQLite creates a consistent backup snapshot.
      // This must happen before BEGIN.
      db.prepare('VACUUM INTO ?').run(destination)
    }

    db.exec('BEGIN IMMEDIATE')

    try {
      const before = new Map()

      if (dryRun) {
        // Remember the original values before updating.
        for (const game of curatedGames) {
          const metadata = game.metadata

          if (
            metadata &&
            typeof metadata === 'object' &&
            !Array.isArray(metadata) &&
            Object.keys(metadata).length > 0
          ) {
            const gameId = `game-${game.bggId}`

            before.set(
              gameId,
              readMetadata(db, gameId),
            )
          }
        }
      }

      const updatedCount = applyCuratedMetadata({
        repository,
        curatedGames,
      })

      if (!dryRun) {
        db.exec('COMMIT')
        return updatedCount
      }

      // Compare the original and updated values.
      const preview = []

      for (const [gameId, oldValues] of before) {
        const newValues = readMetadata(db, gameId)
        const changes = {}

        for (const field of Object.keys(oldValues)) {
          if (oldValues[field] !== newValues[field]) {
            changes[field] = {
              from: oldValues[field],
              to: newValues[field],
            }
          }
        }

        if (Object.keys(changes).length > 0) {
          preview.push({
            gameId,
            changes,
          })
        }
      }

      // Dry run: undo every temporary change.
      db.exec('ROLLBACK')

      return preview
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  } finally {
    db.close()
  }
}

// -----------------------------------------------------------------------------
// Terminal command
// -----------------------------------------------------------------------------

if (require.main === module) {
  try {
    const result = runCatalogueMetadataUpdate({
      dryRun: process.argv.includes('--dry-run'),
    })

    if (Array.isArray(result)) {
      console.log(
        JSON.stringify(result, null, 2),
      )
    } else {
      console.log(
        `Successfully updated ${result} catalogue entries.`,
      )
    }
  } catch (error) {
    console.error(
      'Catalogue metadata update failed:',
      error.message,
    )

    process.exitCode = 1
  }
}

module.exports = {
  runCatalogueMetadataUpdate,
}