/**
 * v3 スキーマ移行：
 *  - channel_memos テーブル新設（チャネル別の店長メモ。1チャネル×1月で1メモ）
 */
import { getDb } from "../lib/db";

const db = getDb();

function tryCreate(sql: string, label: string) {
  try {
    db.exec(sql);
    console.log(`  [+] ${label}`);
  } catch (e) {
    console.log(`  [!] ${label}: ${(e as Error).message}`);
  }
}

console.log("[migrate-v3] start");

tryCreate(
  `CREATE TABLE IF NOT EXISTS channel_memos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    store_id INTEGER NOT NULL,
    channel TEXT NOT NULL,
    year_month TEXT NOT NULL,
    memo_text TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(store_id, channel, year_month)
  )`,
  "channel_memos table",
);
tryCreate(
  `CREATE INDEX IF NOT EXISTS idx_channel_memos_lookup ON channel_memos(store_id, channel, year_month)`,
  "idx_channel_memos_lookup",
);

console.log("[migrate-v3] done");
