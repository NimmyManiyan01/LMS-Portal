const app = require("./src/app");
const { connectDatabase, isDatabaseReady } = require("./src/config/database");
const { port, isProduction } = require("./src/config/env");
const { startExpirationWorker } = require("./src/jobs/expirationWorker");
const { ensureAdminAccount } = require("./src/services/admin/ensureAdminAccount");

connectDatabase()
  .then(async () => {
    if (!isDatabaseReady()) throw new Error("MongoDB unavailable");
    app.listen(port, "127.0.0.1", () => console.log(`KGS API listening on ${port}`));
    startExpirationWorker();
    if (!isProduction) await ensureAdminAccount();
  })
  .catch((error) => console.error("MongoDB connection failed:", error.message));
