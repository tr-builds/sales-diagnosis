/**
 * チャネル別メモ API（T-SEO-R2c）
 *   GET  /api/channel-memos?channel=seo&yearMonth=2026-05
 *   PUT  /api/channel-memos              { channel, yearMonth, memoText }   ← upsert
 *   DELETE /api/channel-memos?channel=seo&yearMonth=2026-05
 *
 * 認証なし、store_id=1 固定。1チャネル×1月で1メモ（UPDATE上書き）。
 */
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

const STORE_ID = 1;
const MAX_MEMO_LEN = 2000;

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const channel = searchParams.get("channel");
  const yearMonth = searchParams.get("yearMonth");
  if (!channel || !yearMonth) return NextResponse.json({ error: "channel and yearMonth required" }, { status: 400 });
  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, memo_text, created_at, updated_at
       FROM channel_memos
       WHERE store_id = ? AND channel = ? AND year_month = ?`,
    )
    .get(STORE_ID, channel, yearMonth) as { id: number; memo_text: string; created_at: string; updated_at: string } | undefined;
  return NextResponse.json({ memo: row ?? null });
}

export async function PUT(req: Request) {
  const body = (await req.json()) as { channel?: string; yearMonth?: string; memoText?: string };
  const channel = body.channel;
  const yearMonth = body.yearMonth;
  const text = (body.memoText ?? "").trim();
  if (!channel || !yearMonth) return NextResponse.json({ error: "channel and yearMonth required" }, { status: 400 });
  if (text.length > MAX_MEMO_LEN) return NextResponse.json({ error: "memo too long" }, { status: 400 });
  const db = getDb();
  const now = new Date().toISOString();
  if (text === "") {
    db.prepare(`DELETE FROM channel_memos WHERE store_id = ? AND channel = ? AND year_month = ?`).run(STORE_ID, channel, yearMonth);
    return NextResponse.json({ ok: true, deleted: true });
  }
  // upsert
  const existing = db
    .prepare(`SELECT id FROM channel_memos WHERE store_id = ? AND channel = ? AND year_month = ?`)
    .get(STORE_ID, channel, yearMonth) as { id: number } | undefined;
  if (existing) {
    db.prepare(`UPDATE channel_memos SET memo_text = ?, updated_at = ? WHERE id = ?`).run(text, now, existing.id);
  } else {
    db.prepare(`INSERT INTO channel_memos (store_id, channel, year_month, memo_text, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`).run(
      STORE_ID, channel, yearMonth, text, now, now,
    );
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const channel = searchParams.get("channel");
  const yearMonth = searchParams.get("yearMonth");
  if (!channel || !yearMonth) return NextResponse.json({ error: "channel and yearMonth required" }, { status: 400 });
  const db = getDb();
  db.prepare(`DELETE FROM channel_memos WHERE store_id = ? AND channel = ? AND year_month = ?`).run(STORE_ID, channel, yearMonth);
  return NextResponse.json({ ok: true });
}
