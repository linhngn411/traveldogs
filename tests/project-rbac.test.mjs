import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createClient } from "@libsql/client";
import { hashPassword, verifyPassword } from "../src/lib/crypto.ts";
import { adminCreateUserSchema, adminUpdateUserSchema } from "../src/lib/validators.ts";

test("libSQL/Turso DB enforces per-Project user permissions cleanly", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "traveldogs-test-"));
  const dbPath = path.join(tmpDir, "test.sqlite");
  const db = createClient({ url: `file:${dbPath}` });

  await db.executeMultiple(`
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

  await db.batch(
    [
      {
        sql: "INSERT INTO users VALUES (?, ?, ?, ?, ?)",
        args: [adminId, "admin", "Admin", hashPassword("admin123"), "admin"],
      },
      {
        sql: "INSERT INTO users VALUES (?, ?, ?, ?, ?)",
        args: [userAId, "minh", "Minh", hashPassword("minh123"), "user"],
      },
      {
        sql: "INSERT INTO users VALUES (?, ?, ?, ?, ?)",
        args: [userBId, "linh", "Linh", hashPassword("linh123"), "user"],
      },
      {
        sql: "INSERT INTO trips VALUES (?, ?, ?)",
        args: [tripDalat, "Đà Lạt", adminId],
      },
      {
        sql: "INSERT INTO trips VALUES (?, ?, ?)",
        args: [tripPhuQuoc, "Phú Quốc", adminId],
      },
      // Admin chỉ cấp cho Minh quyền editor ở Đà Lạt, KHÔNG cấp Phú Quốc
      {
        sql: "INSERT INTO trip_members VALUES (?, ?, ?)",
        args: [tripDalat, userAId, "editor"],
      },
      // Cấp cho Linh quyền viewer ở Phú Quốc
      {
        sql: "INSERT INTO trip_members VALUES (?, ?, ?)",
        args: [tripPhuQuoc, userBId, "viewer"],
      },
    ],
    "write"
  );

  const minhTrips = await db.execute({
    sql: "SELECT trip_id, role FROM trip_members WHERE user_id = ?",
    args: [userAId],
  });
  assert.equal(minhTrips.rows.length, 1);
  assert.equal(minhTrips.rows[0].trip_id, tripDalat);
  assert.equal(minhTrips.rows[0].role, "editor");

  const minhAccessPhuQuoc = await db.execute({
    sql: "SELECT role FROM trip_members WHERE trip_id = ? AND user_id = ?",
    args: [tripPhuQuoc, userAId],
  });
  assert.equal(minhAccessPhuQuoc.rows.length, 0);

  const storedAdmin = await db.execute(
    "SELECT password_hash FROM users WHERE username = 'admin'"
  );
  assert.equal(
    verifyPassword("admin123", String(storedAdmin.rows[0].password_hash)),
    true
  );

  db.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test("admin user validators allow creating and updating admin accounts", () => {
  const createdDefault = adminCreateUserSchema.parse({
    username: "banbe01",
    display_name: "Bạn Bè",
    password: "password123",
  });
  assert.equal(createdDefault.system_role, "user");

  const createdAdmin = adminCreateUserSchema.parse({
    username: "boss02",
    display_name: "Admin Phụ",
    password: "password123",
    system_role: "admin",
  });
  assert.equal(createdAdmin.system_role, "admin");

  const promoted = adminUpdateUserSchema.parse({
    system_role: "admin",
  });
  assert.equal(promoted.system_role, "admin");
});
