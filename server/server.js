import { createApp } from "./app.js";
import { connectDatabase, disconnectDatabase } from "./db.js";
import { config, requireProductionConfig } from "./config.js";
import { seedDatabase } from "./seed.js";
import { StorageManager } from "./storage.js";

requireProductionConfig();

const storageManager = new StorageManager({
  root: config.storageRoot,
  limit: config.storageLimit
});

await connectDatabase();
await seedDatabase();

const app = createApp({ storageManager });
const server = app.listen(config.port, "0.0.0.0", () => {
  console.log(`Shubh Lakshmi Properties listening on port ${config.port}`);
});

async function shutdown(signal) {
  console.log(`Received ${signal}; shutting down`);
  server.close(async () => {
    await disconnectDatabase();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
