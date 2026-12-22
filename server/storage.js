import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export class StorageManager {
  constructor({ root, limit }) {
    this.root = path.resolve(root);
    this.limit = limit;
    this.reservations = new Map();
    this.queue = Promise.resolve();
  }

  ensureDirectories() {
    for (const dir of [
      "",
      "app",
      "uploads",
      "uploads/properties",
      "uploads/branding",
      "uploads/content",
      "temp",
      "config",
      "logs"
    ]) {
      fs.mkdirSync(path.join(this.root, dir), { recursive: true });
    }
  }

  async withLock(operation) {
    const previous = this.queue;
    let release;
    this.queue = new Promise((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      return await operation();
    } finally {
      release();
    }
  }

  diskAvailable() {
    const stats = fs.statfsSync(this.root);
    return stats.bavail * stats.bsize;
  }

  async reserve(bytes, label = "upload") {
    return this.withLock(() => {
      const usage = this.calculateUsage();
      const reserved = [...this.reservations.values()].reduce(
        (sum, item) => sum + item.bytes,
        0
      );
      const diskAvailable = this.diskAvailable();
      if (usage.total + reserved + bytes > this.limit) {
        throw new Error("Project storage quota exceeded");
      }
      if (bytes + 10 * 1024 * 1024 > diskAvailable) {
        throw new Error("Insufficient physical disk space");
      }
      const id = crypto.randomUUID();
      this.reservations.set(id, { bytes, label });
      return id;
    });
  }

  release(id) {
    this.reservations.delete(id);
  }

  calculateUsage() {
    const files = [];
    const categories = {
      app: 0,
      uploads: 0,
      properties: 0,
      branding: 0,
      content: 0,
      temp: 0,
      config: 0,
      logs: 0,
      other: 0
    };
    const walk = (dir) => {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        let stat;
        try {
          stat = fs.lstatSync(full);
        } catch {
          continue;
        }
        if (stat.isSymbolicLink()) continue;
        if (stat.isDirectory()) {
          walk(full);
        } else if (stat.isFile()) {
          const relative = path.relative(this.root, full).split(path.sep).join("/");
          const category = relative.startsWith("uploads/properties/")
            ? "properties"
            : relative.startsWith("uploads/branding/")
              ? "branding"
              : relative.startsWith("uploads/content/")
                ? "content"
                : relative.startsWith("uploads/")
                  ? "uploads"
                  : relative.startsWith("app/")
                    ? "app"
                    : relative.startsWith("temp/")
                      ? "temp"
                      : relative.startsWith("config/")
                        ? "config"
                        : relative.startsWith("logs/")
                          ? "logs"
                          : "other";
          categories[category] += stat.size;
          files.push({ path: relative, size: stat.size, category });
        }
      }
    };
    walk(this.root);
    const total = files.reduce((sum, item) => sum + item.size, 0);
    return {
      total,
      limit: this.limit,
      remaining: Math.max(0, this.limit - total),
      percentage: this.limit ? (total / this.limit) * 100 : 0,
      files,
      categories
    };
  }

  safePath(category, filename) {
    if (
      !["properties", "branding", "content"].includes(category) ||
      path.basename(filename) !== filename ||
      filename.includes("/") ||
      filename.includes("\\")
    ) {
      throw new Error("Invalid storage path");
    }
    const base = path.resolve(this.root, "uploads", category);
    const target = path.resolve(base, filename);
    if (!target.startsWith(`${base}${path.sep}`)) {
      throw new Error("Invalid storage path");
    }
    return target;
  }

  safeDelete(target) {
    const resolved = path.resolve(target);
    if (!resolved.startsWith(`${this.root}${path.sep}`)) {
      throw new Error("Refusing to delete outside project storage");
    }
    const stat = fs.lstatSync(resolved);
    if (stat.isSymbolicLink() || !stat.isFile()) {
      throw new Error("Refusing unsafe file deletion");
    }
    fs.unlinkSync(resolved);
  }
}
