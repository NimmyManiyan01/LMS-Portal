const app = require("./src/app");
const { connectDatabase, isDatabaseReady } = require("./src/config/database");
const { port, isProduction } = require("./src/config/env");
const { startExpirationWorker } = require("./src/jobs/expirationWorker");
const { ensureAdminAccount } = require("./src/services/admin/ensureAdminAccount");

connectDatabase()
  .then(async () => {
    if (!isDatabaseReady()) throw new Error("MongoDB unavailable");
    const host = isProduction ? "0.0.0.0" : "127.0.0.1";
    app.listen(port, host, () => console.log(`KGS API listening on ${host}:${port}`));
    startExpirationWorker();
    if (!isProduction) await ensureAdminAccount();
  })
  .catch((error) => console.error("MongoDB connection failed:", error.message));
