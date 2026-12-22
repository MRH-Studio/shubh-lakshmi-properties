import fs from "node:fs";
import dotenv from "dotenv";
import { config } from "../server/config.js";
import { StorageManager } from "../server/storage.js";

dotenv.config({ path: process.env.ENV_FILE || config.storageRoot + "/config/.env" });

const limit = Number(process.env.STORAGE_LIMIT_BYTES || config.storageLimit);
if (limit !== 5_000_000_000) {
  throw new Error("STORAGE_LIMIT_BYTES must be exactly 5000000000");
}

const manager = new StorageManager({
  root: process.env.STORAGE_ROOT || config.storageRoot,
  limit
});
manager.ensureDirectories();
const usage = manager.calculateUsage();
if (usage.remaining < 0) {
  throw new Error("Storage quota is already exceeded");
}

let diskAvailable;
try {
  diskAvailable = manager.diskAvailable();
} catch {
  diskAvailable = null;
}

console.log(
  JSON.stringify({
    storageRoot: manager.root,
    limit: usage.limit,
    used: usage.total,
    remaining: usage.remaining,
    percentage: usage.percentage,
    physicalDiskAvailable: diskAvailable,
    hardQuotaVerified: false,
    hardQuotaStatus:
      "Not verified: host filesystem quota requires privileged host inspection"
  })
);
