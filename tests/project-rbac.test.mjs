import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { hashPassword, verifyPassword } from "../src/lib/crypto.ts";

test("SQLite local DB enforces per-Project user permissions cleanly", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "traveldogs-test-"));
  const dbPath = path.join(tmpDir, "test.sqlite");
  const db = new DatabaseSync(dbPath);

  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      display_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      system_role TEXT NOT NULL DEFAULT 'user'
    );
    CREATE TABLE trips (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      created_by TEXT NOT NULL REFERENCES users(id)
    );
    CREATE TABLE trip_members (
      trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('owner', 'editor', 'viewer')),
      PRIMARY KEY (trip_id, user_id)
    );
  `);

  const adminId = crypto.randomUUID();
  const userAId = crypto.randomUUID();
  const userBId = crypto.randomUUID();
  const tripDalat = crypto.randomUUID();
  const tripPhuQuoc = crypto.randomUUID();

  db.prepare("INSERT INTO users VALUES (?, ?, ?, ?, ?)").run(
    adminId,
    "admin",
    "Admin",
    hashPassword("admin123"),
    "admin"
  );
  db.prepare("INSERT INTO users VALUES (?, ?, ?, ?, ?)").run(
    userAId,
    "minh",
    "Minh",
    hashPassword("minh123"),
    "user"
  );
  db.prepare("INSERT INTO users VALUES (?, ?, ?, ?, ?)").run(
    userBId,
    "linh",
    "Linh",
    hashPassword("linh123"),
    "user"
  );

  db.prepare("INSERT INTO trips VALUES (?, ?, ?)").run(tripDalat, "Đà Lạt", adminId);
  db.prepare("INSERT INTO trips VALUES (?, ?, ?)").run(tripPhuQuoc, "Phú Quốc", adminId);

  // Admin chỉ cấp cho Minh quyền editor ở Đà Lạt, KHÔNG cấp Phú Quốc
  db.prepare("INSERT INTO trip_members VALUES (?, ?, ?)").run(tripDalat, userAId, "editor");
  // Cấp cho Linh quyền viewer ở Phú Quốc
  db.prepare("INSERT INTO trip_members VALUES (?, ?, ?)").run(tripPhuQuoc, userBId, "viewer");

  const minhTrips = db
    .prepare("SELECT trip_id, role FROM trip_members WHERE user_id = ?")
    .all(userAId);
  assert.equal(minhTrips.length, 1);
  assert.equal(minhTrips[0].trip_id, tripDalat);
  assert.equal(minhTrips[0].role, "editor");

  const minhAccessPhuQuoc = db
    .prepare("SELECT role FROM trip_members WHERE trip_id = ? AND user_id = ?")
    .get(tripPhuQuoc, userAId);
  assert.equal(minhAccessPhuQuoc, undefined);

  const storedAdmin = db
    .prepare("SELECT password_hash FROM users WHERE username = 'admin'")
    .get();
  assert.equal(verifyPassword("admin123", storedAdmin.password_hash), true);

  db.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});
