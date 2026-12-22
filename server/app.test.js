import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { MongoMemoryServer } from "mongodb-memory-server";
import { createApp } from "./app.js";
import { config } from "./config.js";
import { Admin, Settings } from "./models.js";
import { StorageManager } from "./storage.js";

process.env.MONGOMS_START_TIMEOUT = "60000";

function cookiesFrom(response) {
  return (response.headers.getSetCookie?.() || [])
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}

test("admin authentication and public settings API", async (t) => {
  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "slp-app-"));
  const storage = new StorageManager({ root, limit: 5_000_000_000 });
  const app = createApp({ storageManager: storage });
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
    await mongo.stop();
    fs.rmSync(root, { recursive: true, force: true });
  });

  await Admin.create({
    email: "admin@example.test",
    passwordHash: await bcrypt.hash("test-password-123", 12)
  });
  await Settings.create({
    key: "website",
    value: { businessName: "Test Properties", primaryColor: "#8B0000" }
  });

  const publicSettings = await fetch(`${baseUrl}/api/settings`);
  assert.equal(publicSettings.status, 200);
  assert.equal((await publicSettings.json()).businessName, "Test Properties");

  const unauthorized = await fetch(`${baseUrl}/api/auth/me`);
  assert.equal(unauthorized.status, 401);

  const csrfResponse = await fetch(`${baseUrl}/api/auth/csrf`);
  const csrf = (await csrfResponse.json()).csrfToken;
  const csrfCookies = cookiesFrom(csrfResponse);
  const loginResponse = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-Token": csrf,
      Cookie: csrfCookies,
      Origin: new URL(config.publicUrl).origin
    },
    body: JSON.stringify({
      email: "admin@example.test",
      password: "test-password-123"
    })
  });
  assert.equal(loginResponse.status, 200, await loginResponse.clone().text());
  const sessionCookies = cookiesFrom(loginResponse);
  const meResponse = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: sessionCookies }
  });
  assert.equal(meResponse.status, 200);
  assert.equal((await meResponse.json()).email, "admin@example.test");

  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64"
  );
  const form = new FormData();
  form.append("category", "properties");
  form.append("images", new Blob([png], { type: "image/png" }), "pixel.png");
  const uploadResponse = await fetch(`${baseUrl}/api/admin/uploads`, {
    method: "POST",
    headers: {
      "X-CSRF-Token": csrf,
      Cookie: `${csrfCookies}; ${sessionCookies}`,
      Origin: new URL(config.publicUrl).origin
    },
    body: form
  });
  assert.equal(uploadResponse.status, 201, await uploadResponse.clone().text());
  const uploaded = await uploadResponse.json();
  assert.equal(uploaded.length, 1);
  assert.equal(fs.existsSync(path.join(root, uploaded[0].path)), true);

  const served = await fetch(`${baseUrl}/${uploaded[0].path}`);
  assert.equal(served.status, 200);
  assert.equal(served.headers.get("content-type"), "image/webp");
});
