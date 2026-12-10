import test from "node:test";
import assert from "node:assert/strict";
import { hashPassword, verifyPassword, hashToken } from "../src/lib/crypto.ts";

test("hashPassword and verifyPassword work securely with random salts", () => {
  const h1 = hashPassword("dalat2026!");
  const h2 = hashPassword("dalat2026!");

  assert.notEqual(h1, h2, "Mỗi lần hash phải tạo salt ngẫu nhiên khác nhau");
  assert.equal(verifyPassword("dalat2026!", h1), true);
  assert.equal(verifyPassword("dalat2026!", h2), true);
  assert.equal(verifyPassword("wrong-pass", h1), false);
  assert.equal(verifyPassword("dalat2026!", "invalid-format"), false);
});

test("hashToken produces deterministic SHA-256 hex digest", () => {
  const a = hashToken("secret-token-123");
  const b = hashToken("secret-token-123");
  const c = hashToken("secret-token-456");

  assert.equal(a.length, 64);
  assert.equal(a, b);
  assert.notEqual(a, c);
});
