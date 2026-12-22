import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { StorageManager } from "./storage.js";

test("storage quota rejects writes beyond controlled limit", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "slp-quota-"));
  const storage = new StorageManager({ root, limit: 100 });
  storage.ensureDirectories();
  fs.writeFileSync(path.join(root, "uploads", "properties", "existing.bin"), "x".repeat(60));

  await assert.rejects(
    storage.reserve(41, "too-large"),
    /quota exceeded/
  );
  const reservation = await storage.reserve(40, "fits");
  storage.release(reservation);

  fs.rmSync(root, { recursive: true, force: true });
});

test("concurrent reservations are serialized and cannot overbook", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "slp-concurrent-"));
  const storage = new StorageManager({ root, limit: 100 });
  storage.ensureDirectories();

  const results = await Promise.allSettled([
    storage.reserve(60, "first"),
    storage.reserve(60, "second")
  ]);
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  assert.equal(results.filter((result) => result.status === "rejected").length, 1);

  fs.rmSync(root, { recursive: true, force: true });
});

test("storage paths reject traversal", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "slp-path-"));
  const storage = new StorageManager({ root, limit: 100 });
  assert.throws(() => storage.safePath("properties", "../secret"), /Invalid storage path/);
  assert.throws(() => storage.safePath("properties", "sub/file"), /Invalid storage path/);
  fs.rmSync(root, { recursive: true, force: true });
});
