import crypto from "crypto";

const SCRYPT_KEYLEN = 64;

export function generateRandomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function generateInviteToken(): string {
  return generateRandomToken(32);
}

export function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function hashInviteToken(rawToken: string): string {
  return hashToken(rawToken);
}

/**
 * Băm mật khẩu bằng scrypt + salt 16 byte ngẫu nhiên (chạy hoàn toàn bằng Node crypto).
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto
    .scryptSync(password, salt, SCRYPT_KEYLEN)
    .toString("hex");
  return `scrypt$${salt}$${derived}`;
}

/**
 * Kiểm tra mật khẩu an toàn trước timing attack.
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hexKey] = parts;
  if (!salt || !hexKey) return false;

  const expected = Buffer.from(hexKey, "hex");
  const actual = crypto.scryptSync(password, salt, expected.length);
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}
