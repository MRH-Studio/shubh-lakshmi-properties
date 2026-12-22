import dotenv from "dotenv";
import path from "node:path";

const envFile = process.env.ENV_FILE || "/home/mrh123/data/Project-3/config/.env";
dotenv.config({ path: envFile });
dotenv.config();

export const config = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT || 3000),
  mongoUri: process.env.MONGODB_URI || "",
  publicUrl: process.env.PUBLIC_URL || "http://localhost:3000",
  cookieSecret: process.env.COOKIE_SECRET || "development-only-cookie-secret",
  sessionSecret: process.env.SESSION_SECRET || "development-only-session-secret",
  storageRoot:
    process.env.STORAGE_ROOT || "/home/mrh123/data/Project-3",
  storageLimit:
    Number(process.env.STORAGE_LIMIT_BYTES || 5_000_000_000),
  adminEmail: process.env.ADMIN_EMAIL || "",
  adminPassword: process.env.ADMIN_PASSWORD || "",
  appDir: path.resolve(process.cwd(), "dist")
};

export function requireProductionConfig() {
  if (config.nodeEnv !== "production") return;
  const missing = [];
  if (!config.mongoUri) missing.push("MONGODB_URI");
  if (
    config.cookieSecret === "development-only-cookie-secret" ||
    config.sessionSecret === "development-only-session-secret"
  ) {
    missing.push("COOKIE_SECRET/SESSION_SECRET");
  }
  if (missing.length) {
    throw new Error(`Missing production configuration: ${missing.join(", ")}`);
  }
}
