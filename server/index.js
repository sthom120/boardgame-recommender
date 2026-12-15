require("dotenv").config();

const { createApp } = require("./app");

const {
  createCatalogueRecommendationService,
} = require("./services/catalogueRecommendationService");

// -----------------------------------------------------------------------------
// Production dependencies
// -----------------------------------------------------------------------------

// Read recommendations from our local SQLite catalogue.
const { recommendationService, close } = createCatalogueRecommendationService();

const app = createApp({
  recommendationService,
});

// -----------------------------------------------------------------------------
// Server startup
// -----------------------------------------------------------------------------

const PORT = process.env.PORT || 3001;

const server = app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log("Recommendation source: SQLite catalogue");
});

// Close the database when the server shuts down.
function shutdown() {
  server.close(() => {
    close();
  });
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
