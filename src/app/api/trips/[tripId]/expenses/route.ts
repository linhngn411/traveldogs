import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireTripRole } from "@/lib/auth";
import { getDb, toPlain } from "@/lib/db";
import { deleteAttachment } from "@/lib/storage";
import { createExpenseSchema } from "@/lib/validators";
import { splitEqualVnd } from "@/lib/settlement";
import { formatVnd } from "@/lib/utils";
import { emitTripUpdate } from "@/lib/realtime";
import { z } from "zod";

const patchExpenseSchema = z.union([
  z.object({
    expense_id: z.string().uuid(),
    user_id: z.string().uuid(),
    is_settled: z.boolean(),
  }),
  z.object({
    expense_id: z.string().uuid(),
    payment_source: z.enum(["fund", "personal"]),
    paid_by: z.string().uuid().optional(),
  }),
]);

export async function POST(
  request: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripRole(tripId, ["owner", "editor"]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = createExpenseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dữ liệu chi phí không hợp lệ" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  let splits: Array<{ user_id: string; share_vnd: number }>;

  if (d.split_type === "custom" && d.custom_splits && d.custom_splits.length > 0) {
    const sum = d.custom_splits.reduce((acc, s) => acc + s.share_vnd, 0);
    if (sum !== d.amount_vnd) {
      return NextResponse.json(
        {
          error: `Tổng tiền chia tùy chọn (${formatVnd(sum)}) chưa khớp tổng hóa đơn (${formatVnd(d.amount_vnd)})`,
        },
        { status: 400 }
      );
    }
    splits = d.custom_splits;
  } else {
    splits = splitEqualVnd(d.amount_vnd, d.participant_ids);
  }

  const db = await getDb();
  const expenseId = crypto.randomUUID();
  const now = new Date().toISOString();
  let spentAt = now;
  if (d.spent_at) {
    const parsedDate = new Date(d.spent_at);
    if (!Number.isNaN(parsedDate.getTime())) {
      spentAt = parsedDate.toISOString();
    }
  }

  const splitRows = splits.map((s) => {
    const settled = d.payment_source === "fund" ? true : s.user_id === d.paid_by;
    return {
      expense_id: expenseId,
      user_id: s.user_id,
      share_vnd: s.share_vnd,
      is_settled: settled,
    };
  });

  await db.batch([
    {
      sql: `INSERT INTO expenses (
              id, trip_id, itinerary_item_id, place_id, title, amount_vnd, category,
              payment_source, paid_by, split_type, spent_at, note, created_by, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        expenseId,
        tripId,
        d.itinerary_item_id || null,
        d.place_id || null,
        d.title,
        d.amount_vnd,
        d.category,
        d.payment_source,
        d.paid_by,
        d.split_type,
        spentAt,
        d.note || null,
        auth.user.id,
        now,
      ],
    },
    ...splitRows.map((s) => ({
      sql: `INSERT INTO expense_splits (expense_id, user_id, share_vnd, is_settled)
            VALUES (?, ?, ?, ?)`,
      args: [expenseId, s.user_id, s.share_vnd, s.is_settled ? 1 : 0],
    })),
  ]);

  await emitTripUpdate(tripId, "expense_added");

  const expense = await db.queryOne<Record<string, unknown>>(
    "SELECT * FROM expenses WHERE id = ?",
    [expenseId]
  );

  return NextResponse.json(
    { expense: toPlain({ ...expense, splits: splitRows }) },
    { status: 201 }
  );
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripRole(tripId, ["owner", "editor"]);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = patchExpenseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }

  const db = await getDb();
  const owned = await db.queryOne<{ id: string; paid_by: string }>(
    "SELECT id, paid_by FROM expenses WHERE id = ? AND trip_id = ?",
    [parsed.data.expense_id, tripId]
  );
  if (!owned) {
    return NextResponse.json({ error: "Không tìm thấy khoản chi" }, { status: 404 });
  }

  if ("payment_source" in parsed.data) {
    const nextPaidBy = parsed.data.paid_by ?? owned.paid_by;
    await db.batch([
      {
        sql: "UPDATE expenses SET payment_source = ?, paid_by = ? WHERE id = ? AND trip_id = ?",
        args: [parsed.data.payment_source, nextPaidBy, parsed.data.expense_id, tripId],
      },
      parsed.data.payment_source === "fund"
        ? {
            sql: "UPDATE expense_splits SET is_settled = 1 WHERE expense_id = ?",
            args: [parsed.data.expense_id],
          }
        : {
            sql: "UPDATE expense_splits SET is_settled = CASE WHEN user_id = ? THEN 1 ELSE 0 END WHERE expense_id = ?",
            args: [nextPaidBy, parsed.data.expense_id],
          },
    ]);
    await emitTripUpdate(tripId, "expense_updated");
    return NextResponse.json({ ok: true });
  }

  await db.execute(
    "UPDATE expense_splits SET is_settled = ? WHERE expense_id = ? AND user_id = ?",
    [parsed.data.is_settled ? 1 : 0, parsed.data.expense_id, parsed.data.user_id]
  );

  await emitTripUpdate(tripId, "expense_settled");
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  const { tripId } = await context.params;
  const auth = await requireTripRole(tripId, ["owner", "editor"]);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const expenseId = new URL(request.url).searchParams.get("expenseId");
  if (!expenseId) {
    return NextResponse.json({ error: "Thiếu expenseId" }, { status: 400 });
  }

  const db = await getDb();
  const files = await db.queryAll<{ storage_path: string | null }>(
    "SELECT storage_path FROM attachments WHERE trip_id = ? AND expense_id = ?",
    [tripId, expenseId]
  );

  await Promise.all(
    files
      .filter((f): f is { storage_path: string } => Boolean(f.storage_path))
      .map((f) => deleteAttachment(f.storage_path))
  );

  await db.execute("DELETE FROM expenses WHERE id = ? AND trip_id = ?", [
    expenseId,
    tripId,
  ]);

  await emitTripUpdate(tripId, "expense_deleted");
  return NextResponse.json({ ok: true });
}
