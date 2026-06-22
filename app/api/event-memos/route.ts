/**
 * イベントメモ CRUD API（T-D3）
 *
 * GET    /api/event-memos?eventId=N         一覧取得（新しい順）
 * POST   /api/event-memos                    新規作成 { eventId, memoText }
 * PATCH  /api/event-memos                    更新     { id, memoText }
 * DELETE /api/event-memos?id=N               削除
 *
 * 認証なし（インナーツール前提）。store_id=1 固定。
 */
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

const STORE_ID = 1;
const MAX_MEMO_LEN = 2000;
const MAX_MEMOS_PER_EVENT = 10;

type MemoRow = {
  id: number;
  store_id: number;
  event_id: number;
  memo_text: string;
  created_at: string;
  updated_at: string;
};

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const eventId = Number(searchParams.get("eventId"));
  if (!eventId) return NextResponse.json({ error: "eventId required" }, { status: 400 });
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, store_id, event_id, memo_text, created_at, updated_at
       FROM event_memos
       WHERE store_id = ? AND event_id = ?
       ORDER BY created_at DESC`,
    )
    .all(STORE_ID, eventId) as MemoRow[];
  return NextResponse.json({ memos: rows });
}

export async function POST(req: Request) {
  const body = (await req.json()) as { eventId?: number; memoText?: string };
  const eventId = Number(body.eventId);
  const text = (body.memoText ?? "").trim();
  if (!eventId || !text) return NextResponse.json({ error: "eventId and memoText required" }, { status: 400 });
  if (text.length > MAX_MEMO_LEN) return NextResponse.json({ error: `memo too long (>${MAX_MEMO_LEN})` }, { status: 400 });
  const db = getDb();
  const count = db
    .prepare(`SELECT COUNT(*) AS c FROM event_memos WHERE store_id = ? AND event_id = ?`)
    .get(STORE_ID, eventId) as { c: number };
  if (count.c >= MAX_MEMOS_PER_EVENT) {
    return NextResponse.json({ error: `max ${MAX_MEMOS_PER_EVENT} memos per event` }, { status: 400 });
  }
  const now = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO event_memos (store_id, event_id, memo_text, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(STORE_ID, eventId, text, now, now);
  return NextResponse.json({ id: Number(result.lastInsertRowid) });
}

export async function PATCH(req: Request) {
  const body = (await req.json()) as { id?: number; memoText?: string };
  const id = Number(body.id);
  const text = (body.memoText ?? "").trim();
  if (!id || !text) return NextResponse.json({ error: "id and memoText required" }, { status: 400 });
  if (text.length > MAX_MEMO_LEN) return NextResponse.json({ error: "memo too long" }, { status: 400 });
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(`UPDATE event_memos SET memo_text = ?, updated_at = ? WHERE id = ? AND store_id = ?`).run(text, now, id, STORE_ID);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = Number(searchParams.get("id"));
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  const db = getDb();
  db.prepare(`DELETE FROM event_memos WHERE id = ? AND store_id = ?`).run(id, STORE_ID);
  return NextResponse.json({ ok: true });
}
