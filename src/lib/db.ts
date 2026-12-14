import fs from "fs";
import path from "path";
import crypto from "crypto";
import type { Client, InValue, ResultSet } from "@libsql/client";
import { hashPassword } from "@/lib/crypto";

export type SqlValue = InValue;

export interface DbClient {
  queryAll<T = Record<string, unknown>>(
    sql: string,
    args?: SqlValue[]
  ): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(
    sql: string,
    args?: SqlValue[]
  ): Promise<T | undefined>;
  execute(sql: string, args?: SqlValue[]): Promise<{ rowsAffected: number }>;
  batch(statements: Array<{ sql: string; args?: SqlValue[] }>): Promise<void>;
  raw: Client;
}

const DATA_DIR = path.resolve(
  process.cwd(),
  process.env.LOCAL_DATA_DIR || ".local-data"
);
const DB_PATH = path.join(DATA_DIR, "traveldogs.sqlite");

const SCHEMA_VERSION = 8;

const globalForDb = globalThis as typeof globalThis & {
  __traveldogsDb?: DbClient;
  __traveldogsDbKey?: string;
  __traveldogsSchemaVersion?: number;
  __traveldogsDbInitPromise?: Promise<DbClient>;
};

export function isRemoteDatabase(): boolean {
  return Boolean(process.env.TURSO_DATABASE_URL?.trim());
}

function rowsToObjects<T>(rs: ResultSet): T[] {
  return rs.rows.map((row) => {
    const obj: Record<string, unknown> = {};
    for (let i = 0; i < rs.columns.length; i++) {
      const col = rs.columns[i];
      const val = row[i];
      obj[col] = typeof val === "bigint" ? Number(val) : val;
    }
    return obj as T;
  });
}

function wrapClient(raw: Client): DbClient {
  return {
    async queryAll<T = Record<string, unknown>>(
      sql: string,
      args: SqlValue[] = []
    ): Promise<T[]> {
      const rs = await raw.execute({ sql, args });
      return rowsToObjects<T>(rs);
    },
    async queryOne<T = Record<string, unknown>>(
      sql: string,
      args: SqlValue[] = []
    ): Promise<T | undefined> {
      const rs = await raw.execute({ sql, args });
      const list = rowsToObjects<T>(rs);
      return list[0];
    },
    async execute(
      sql: string,
      args: SqlValue[] = []
    ): Promise<{ rowsAffected: number }> {
      const rs = await raw.execute({ sql, args });
      return { rowsAffected: rs.rowsAffected };
    },
    async batch(
      statements: Array<{ sql: string; args?: SqlValue[] }>
    ): Promise<void> {
      if (statements.length === 0) return;
      await raw.batch(
        statements.map((s) => ({ sql: s.sql, args: s.args ?? [] })),
        "write"
      );
    },
    raw,
  };
}

async function initSchema(db: DbClient, isLocal: boolean): Promise<void> {
  if (isLocal) {
    await db.raw.executeMultiple(`
      PRAGMA journal_mode = WAL;
      PRAGMA busy_timeout = 5000;
    `);
  }

  await db.raw.executeMultiple(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      display_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      system_role TEXT NOT NULL DEFAULT 'user' CHECK (system_role IN ('admin', 'user')),
      is_active INTEGER NOT NULL DEFAULT 1,
      avatar_url TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);

    CREATE TABLE IF NOT EXISTS trips (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      emoji TEXT NOT NULL DEFAULT 'trees',
      thumbnail TEXT,
      description TEXT,
      start_date TEXT,
      end_date TEXT,
      budget_vnd INTEGER NOT NULL DEFAULT 0,
      sync_version INTEGER NOT NULL DEFAULT 1,
      created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS trip_members (
      trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('owner', 'editor', 'viewer')),
      joined_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (trip_id, user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_trip_members_user_id ON trip_members(user_id);

    CREATE TABLE IF NOT EXISTS user_pinned_trips (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      pinned_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, trip_id)
    );
    CREATE INDEX IF NOT EXISTS idx_user_pinned_trips_user_id ON user_pinned_trips(user_id, pinned_at DESC);

    CREATE TABLE IF NOT EXISTS user_home_section_states (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      section_key TEXT NOT NULL CHECK (section_key IN ('pinned', 'ongoing', 'upcoming', 'completed')),
      is_collapsed INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, section_key)
    );

    CREATE TABLE IF NOT EXISTS trip_invites (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL DEFAULT 'editor' CHECK (role IN ('editor', 'viewer')),
      expires_at TEXT NOT NULL,
      max_uses INTEGER,
      uses_count INTEGER NOT NULL DEFAULT 0,
      revoked_at TEXT,
      created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_trip_invites_trip_id ON trip_invites(trip_id);

    CREATE TABLE IF NOT EXISTS saved_places (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      google_place_id TEXT,
      name TEXT NOT NULL,
      address TEXT,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      google_maps_uri TEXT,
      category TEXT NOT NULL DEFAULT 'other',
      note TEXT,
      saved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_saved_places_trip_id ON saved_places(trip_id);

    CREATE TABLE IF NOT EXISTS trip_days (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      day_index INTEGER NOT NULL DEFAULT 0,
      label TEXT NOT NULL,
      date TEXT,
      custom_item_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_trip_days_trip_id ON trip_days(trip_id, day_index);

    CREATE TABLE IF NOT EXISTS itinerary_items (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      day_id TEXT NOT NULL REFERENCES trip_days(id) ON DELETE CASCADE,
      place_id TEXT REFERENCES saved_places(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'other',
      start_time TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      transport TEXT,
      estimated_cost_vnd INTEGER NOT NULL DEFAULT 0,
      pre_book INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'done', 'skipped')),
      note TEXT,
      thumbnail_attachment_id TEXT,
      updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_itinerary_items_day_sort ON itinerary_items(day_id, sort_order);
    CREATE INDEX IF NOT EXISTS idx_itinerary_items_trip_id ON itinerary_items(trip_id);

    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      itinerary_item_id TEXT REFERENCES itinerary_items(id) ON DELETE SET NULL,
      place_id TEXT REFERENCES saved_places(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      amount_vnd INTEGER NOT NULL,
      category TEXT NOT NULL DEFAULT 'food',
      payment_source TEXT NOT NULL DEFAULT 'fund' CHECK (payment_source IN ('fund', 'personal')),
      paid_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      split_type TEXT NOT NULL DEFAULT 'equal' CHECK (split_type IN ('equal', 'custom')),
      spent_at TEXT NOT NULL DEFAULT (datetime('now')),
      note TEXT,
      created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_expenses_trip_id ON expenses(trip_id, spent_at DESC);

    CREATE TABLE IF NOT EXISTS fund_contributions (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      amount_vnd INTEGER NOT NULL,
      note TEXT,
      contributed_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_fund_contributions_trip_id ON fund_contributions(trip_id, contributed_at DESC);

    CREATE TABLE IF NOT EXISTS expense_splits (
      expense_id TEXT NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      share_vnd INTEGER NOT NULL,
      is_settled INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (expense_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      expense_id TEXT REFERENCES expenses(id) ON DELETE CASCADE,
      itinerary_item_id TEXT REFERENCES itinerary_items(id) ON DELETE CASCADE,
      kind TEXT NOT NULL DEFAULT 'receipt' CHECK (kind IN ('receipt', 'photo', 'link')),
      storage_path TEXT,
      external_url TEXT,
      mime_type TEXT,
      file_size INTEGER,
      caption TEXT,
      uploaded_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_attachments_trip_id ON attachments(trip_id, created_at DESC);
  `);

  // Tự động bổ sung cột mới cho database đã khởi tạo trước đó
  const tripCols = await db.queryAll<{ name: string }>("PRAGMA table_info(trips)");
  if (!tripCols.some((c) => c.name === "thumbnail")) {
    await db.execute("ALTER TABLE trips ADD COLUMN thumbnail TEXT;");
  }
  if (!tripCols.some((c) => c.name === "sync_version")) {
    await db.execute(
      "ALTER TABLE trips ADD COLUMN sync_version INTEGER NOT NULL DEFAULT 1;"
    );
  }

  const dayColumns = await db.queryAll<{ name: string }>("PRAGMA table_info(trip_days)");
  if (!dayColumns.some((column) => column.name === "custom_item_order")) {
    await db.batch([
      { sql: "ALTER TABLE trip_days ADD COLUMN custom_item_order INTEGER NOT NULL DEFAULT 0" },
      {
        // Giữ các ngày có thứ tự đã lưu khác thứ tự thêm hoạt động.
        sql: `UPDATE trip_days SET custom_item_order = 1 WHERE id IN (
          SELECT day_id FROM (
            SELECT day_id, rowid,
                   LAG(rowid) OVER (PARTITION BY day_id ORDER BY sort_order, rowid) AS previous_rowid
            FROM itinerary_items
          ) WHERE previous_rowid > rowid
        )`,
      },
    ]).catch(async (error: unknown) => {
      const columns = await db.queryAll<{ name: string }>("PRAGMA table_info(trip_days)");
      if (!columns.some((column) => column.name === "custom_item_order")) throw error;
    });
  }

  const expenseCols = await db.queryAll<{ name: string }>(
    "PRAGMA table_info(expenses)"
  );
  if (!expenseCols.some((c) => c.name === "payment_source")) {
    await db.execute(
      "ALTER TABLE expenses ADD COLUMN payment_source TEXT NOT NULL DEFAULT 'fund';"
    );
  }

  const itemCols = await db.queryAll<{ name: string }>(
    "PRAGMA table_info(itinerary_items)"
  );
  if (!itemCols.some((c) => c.name === "thumbnail_attachment_id")) {
    await db.execute(
      "ALTER TABLE itinerary_items ADD COLUMN thumbnail_attachment_id TEXT;"
    );
  }
}

async function seedInitialData(db: DbClient): Promise<void> {
  const existingUsers = await db.queryOne<{ cnt: number }>(
    "SELECT COUNT(*) as cnt FROM users"
  );

  if (existingUsers && Number(existingUsers.cnt) > 0) return;

  const adminUsername = (process.env.ADMIN_USERNAME || "admin").trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || "admin123";
  const adminName = process.env.ADMIN_DISPLAY_NAME || "Admin TravelDogs";
  const adminId = crypto.randomUUID();
  const now = new Date().toISOString();

  const tripId = crypto.randomUUID();
  const day1Id = crypto.randomUUID();
  const day2Id = crypto.randomUUID();
  const day3Id = crypto.randomUUID();
  const place1Id = crypto.randomUUID();
  const place2Id = crypto.randomUUID();
  const place3Id = crypto.randomUUID();
  const item1Id = crypto.randomUUID();
  const item2Id = crypto.randomUUID();
  const expId = crypto.randomUUID();

  try {
    await db.batch([
      {
        sql: `INSERT INTO users (id, username, display_name, password_hash, system_role, is_active, created_at, updated_at)
              VALUES (?, ?, ?, ?, 'admin', 1, ?, ?)`,
        args: [
          adminId,
          adminUsername,
          adminName,
          hashPassword(adminPassword),
          now,
          now,
        ],
      },
      {
        sql: `INSERT INTO trips (id, name, emoji, description, start_date, end_date, budget_vnd, sync_version, created_by, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
        args: [
          tripId,
          "Chó đi Đà Lạt",
          "trees",
          "Dự án mẫu tạo sẵn — bạn có thể sửa hoặc tạo Dự án mới.",
          "2026-03-13",
          "2026-03-15",
          12000000,
          adminId,
          now,
          now,
        ],
      },
      {
        sql: `INSERT INTO trip_members (trip_id, user_id, role, joined_at)
              VALUES (?, ?, 'owner', ?)`,
        args: [tripId, adminId, now],
      },
      {
        sql: `INSERT INTO trip_days (id, trip_id, day_index, label, date, created_at)
              VALUES (?, ?, ?, ?, ?, ?)`,
        args: [day1Id, tripId, 0, "Ngày 1 – Đến Đà Lạt", "2026-03-13", now],
      },
      {
        sql: `INSERT INTO trip_days (id, trip_id, day_index, label, date, created_at)
              VALUES (?, ?, ?, ?, ?, ?)`,
        args: [day2Id, tripId, 1, "Ngày 2 – Săn mây & Cafe", "2026-03-14", now],
      },
      {
        sql: `INSERT INTO trip_days (id, trip_id, day_index, label, date, created_at)
              VALUES (?, ?, ?, ?, ?, ?)`,
        args: [day3Id, tripId, 2, "Ngày 3 – Chợ & Về", "2026-03-15", now],
      },
      {
        sql: `INSERT INTO saved_places (id, trip_id, google_place_id, name, address, lat, lng, google_maps_uri, category, note, saved_by, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          place1Id,
          tripId,
          "local-dalat-miquang",
          "Mì Quảng Dì Út",
          "Phường 1, TP. Đà Lạt, Lâm Đồng",
          11.9455,
          108.4362,
          null,
          "food",
          "Ăn sáng sớm để đỡ đông",
          adminId,
          now,
        ],
      },
      {
        sql: `INSERT INTO saved_places (id, trip_id, google_place_id, name, address, lat, lng, google_maps_uri, category, note, saved_by, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          place2Id,
          tripId,
          "local-dalat-lamvien",
          "Quảng trường Lâm Viên",
          "Đường Trần Quốc Toản, P.1, Đà Lạt",
          11.9358,
          108.4416,
          null,
          "photo",
          "Check-in nụ hoa Atiso bên Hồ Xuân Hương",
          adminId,
          now,
        ],
      },
      {
        sql: `INSERT INTO saved_places (id, trip_id, google_place_id, name, address, lat, lng, google_maps_uri, category, note, saved_by, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          place3Id,
          tripId,
          "local-dalat-tulanh",
          "Lẩu Gà Lá É Tao Ngộ",
          "Đường 3/4, Phường 3, TP. Đà Lạt",
          11.9296,
          108.4468,
          null,
          "food",
          "Nên đặt bàn hoặc đi trước 18h",
          adminId,
          now,
        ],
      },
      {
        sql: `INSERT INTO itinerary_items (id, trip_id, day_id, place_id, title, type, start_time, sort_order, transport, estimated_cost_vnd, pre_book, status, note, updated_by, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          item1Id,
          tripId,
          day1Id,
          place1Id,
          "Ăn sáng Mì Quảng Dì Út",
          "food",
          "08:00",
          0,
          "Xe máy",
          200000,
          0,
          "planned",
          "Gọi thêm chả ram giòn",
          adminId,
          now,
          now,
        ],
      },
      {
        sql: `INSERT INTO itinerary_items (id, trip_id, day_id, place_id, title, type, start_time, sort_order, transport, estimated_cost_vnd, pre_book, status, note, updated_by, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          item2Id,
          tripId,
          day1Id,
          place2Id,
          "Dạo & chụp ảnh Quảng trường Lâm Viên",
          "photo",
          "09:30",
          1,
          "Đi bộ",
          0,
          0,
          "planned",
          "Gửi xe dưới hầm siêu thị GO!",
          adminId,
          now,
          now,
        ],
      },
      {
        sql: `INSERT INTO itinerary_items (id, trip_id, day_id, place_id, title, type, start_time, sort_order, transport, estimated_cost_vnd, pre_book, status, note, updated_by, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          crypto.randomUUID(),
          tripId,
          day1Id,
          place3Id,
          "Ăn tối Lẩu Gà Lá É",
          "food",
          "18:00",
          2,
          "Xe máy",
          600000,
          1,
          "planned",
          "Nồi lớn 300k cho 2 người, gọi 2 nồi",
          adminId,
          now,
          now,
        ],
      },
      {
        sql: `INSERT INTO expenses (id, trip_id, itinerary_item_id, place_id, title, amount_vnd, category, payment_source, paid_by, split_type, spent_at, note, created_by, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, 'fund', ?, 'equal', ?, ?, ?, ?)`,
        args: [
          expId,
          tripId,
          item1Id,
          place1Id,
          "Đặt cọc thuê xe máy",
          500000,
          "travel",
          adminId,
          now,
          "Chi phí mẫu — bạn có thể thêm hóa đơn ảnh thật tại đây",
          adminId,
          now,
        ],
      },
      {
        sql: `INSERT INTO expense_splits (expense_id, user_id, share_vnd, is_settled)
              VALUES (?, ?, ?, 1)`,
        args: [expId, adminId, 500000],
      },
    ]);
  } catch (err) {
    // Trường hợp 2 serverless cold-start chạy seed cùng lúc -> bỏ qua lỗi UNIQUE
    const msg = err instanceof Error ? err.message : String(err);
    if (!msg.includes("UNIQUE")) {
      throw err;
    }
  }
}

export async function getDb(): Promise<DbClient> {
  const remoteUrl = process.env.TURSO_DATABASE_URL?.trim();
  const dbKey = remoteUrl ? `remote:${remoteUrl}` : `local:${DB_PATH}`;

  if (
    globalForDb.__traveldogsDb &&
    globalForDb.__traveldogsDbKey === dbKey &&
    globalForDb.__traveldogsSchemaVersion === SCHEMA_VERSION
  ) {
    return globalForDb.__traveldogsDb;
  }

  if (globalForDb.__traveldogsDbInitPromise && globalForDb.__traveldogsDbKey === dbKey) {
    return globalForDb.__traveldogsDbInitPromise;
  }

  const initPromise = (async (): Promise<DbClient> => {
    if (!remoteUrl && process.env.VERCEL === "1") {
      throw new Error(
        "Chưa cấu hình TURSO_DATABASE_URL trên Vercel. Hãy tạo database tại turso.tech rồi thêm TURSO_DATABASE_URL và TURSO_AUTH_TOKEN vào Vercel Environment Variables."
      );
    }

    let raw: Client;
    const isLocal = !remoteUrl;

    if (remoteUrl) {
      // Dùng client thuần Web/HTTP cho Turso trên Vercel (không cần native binary, cold-start siêu nhanh)
      const { createClient } = await import("@libsql/client/web");
      raw = createClient({
        url: remoteUrl,
        authToken: process.env.TURSO_AUTH_TOKEN?.trim() || undefined,
      });
    } else {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const { createClient } = await import("@libsql/client");
      raw = createClient({
        url: `file:${DB_PATH}`,
      });
    }

    const db = wrapClient(raw);
    await initSchema(db, isLocal);
    await seedInitialData(db);

    globalForDb.__traveldogsDb = db;
    globalForDb.__traveldogsDbKey = dbKey;
    globalForDb.__traveldogsSchemaVersion = SCHEMA_VERSION;
    return db;
  })();

  globalForDb.__traveldogsDbKey = dbKey;
  globalForDb.__traveldogsDbInitPromise = initPromise;

  try {
    return await initPromise;
  } catch (err) {
    globalForDb.__traveldogsDbInitPromise = undefined;
    throw err;
  }
}

export function getLocalDataDir(): string {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  return DATA_DIR;
}

/**
 * Chuyển đệ quy dữ liệu sang plain object chuẩn (`Object.prototype`)
 * an toàn khi truyền từ Server Component sang Client Component trong Next.js.
 */
export function toPlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
