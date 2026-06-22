/**
 * v2 スキーマ移行：
 *  - monthly_product に new_orders / repeat_orders を追加（論点2: 新規/リピート購入数）
 *  - coupons に utilization_revenue を追加（論点4: クーポン経由売上）
 *  - event_memos テーブル新設（論点5: イベントメモ機能）
 *
 * 既存DBに対しては ALTER TABLE で非破壊的に追加。再実行可能（IF NOT EXISTS 相当）。
 *
 * 使い方:
 *   npx tsx scripts/migrate-v2.ts
 */
import { getDb } from "../lib/db";

const db = getDb();

function tryAddColumn(table: string, column: string, type: string) {
  try {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
    console.log(`  [+] ${table}.${column} ${type}`);
  } catch (e) {
    const msg = (e as Error).message;
    if (msg.includes("duplicate column") || msg.includes("already exists")) {
      console.log(`  [=] ${table}.${column} (already exists)`);
    } else {
      throw e;
    }
  }
}

function tryCreate(sql: string, label: string) {
  try {
    db.exec(sql);
    console.log(`  [+] ${label}`);
  } catch (e) {
    console.log(`  [!] ${label}: ${(e as Error).message}`);
  }
}

console.log("[migrate-v2] start");

// 論点2: monthly_product に購入区分の列追加
tryAddColumn("monthly_product", "new_orders", "INTEGER");
tryAddColumn("monthly_product", "repeat_orders", "INTEGER");

// 論点4: クーポン経由売上
tryAddColumn("coupons", "utilization_revenue", "INTEGER");
tryAddColumn("coupons", "utilization_revenue_source", "TEXT"); // 'actual' or 'estimated'

// 論点5: イベントメモ
tryCreate(
  `CREATE TABLE IF NOT EXISTS event_memos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    store_id INTEGER NOT NULL,
    event_id INTEGER NOT NULL,
    memo_text TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (event_id) REFERENCES rakuten_events(id)
  )`,
  "event_memos table",
);
tryCreate(
  `CREATE INDEX IF NOT EXISTS idx_event_memos_event ON event_memos(event_id)`,
  "idx_event_memos_event",
);
tryCreate(
  `CREATE INDEX IF NOT EXISTS idx_event_memos_store_event ON event_memos(store_id, event_id, created_at DESC)`,
  "idx_event_memos_store_event",
);

console.log("[migrate-v2] done");
