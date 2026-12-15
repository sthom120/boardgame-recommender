
const ALLOWED_METADATA_FIELDS = [
  'isIncluded',
  'contentClassification',
  'availabilityStatus',
  'availabilityCheckedAt',
]

// -----------------------------------------------------------------------------
// Apply Shuffled-owned metadata without fetching BGG data
// -----------------------------------------------------------------------------

function applyCuratedMetadata({
  repository,
  curatedGames = require('./curatedGames.json'),
}) {
  // Validate every entry before updating the database.
  // This prevents a later invalid field from causing
  // an earlier game to be updated unnecessarily.

  const updates = []

  for (const game of curatedGames) {
    const metadata = game.metadata

    // Games without metadata do not need updating.
    if (metadata === undefined) {
      continue
    }

    if (
      metadata === null ||
      typeof metadata !== 'object' ||
      Array.isArray(metadata)
    ) {
      throw new TypeError(
        `Invalid metadata for game ${game.bggId}`,
      )
    }

    const fields = Object.keys(metadata)

    for (const field of fields) {
      if (!ALLOWED_METADATA_FIELDS.includes(field)) {
        throw new TypeError(
          `Unsupported metadata field: ${field}`,
        )
      }
    }

    // An empty metadata object requires no update.
    if (fields.length === 0) {
      continue
    }

    updates.push({
      gameId: `game-${game.bggId}`,
      metadata,
    })
  }

  // All field names are now validated.
  // Apply the updates to existing catalogue entries.

  for (const update of updates) {
    repository.updateCatalogueEntry(
      update.gameId,
      update.metadata,
    )
  }

  // Return the number of entries updated.
  return updates.length
}

module.exports = {
  applyCuratedMetadata,
}
