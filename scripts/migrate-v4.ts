/**
 * v4 スキーマ移行：
 *  - new_repeat_daily: 店舗全体の日次「新規/リピート」売上内訳
 */
import { getDb } from "../lib/db";

const db = getDb();

function tryExec(sql: string, label: string) {
  try {
    db.exec(sql);
    console.log(`  [+] ${label}`);
  } catch (e) {
    console.log(`  [!] ${label}: ${(e as Error).message}`);
  }
}

console.log("[migrate-v4] start");
tryExec(
  `CREATE TABLE IF NOT EXISTS new_repeat_daily (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    store_id INTEGER NOT NULL REFERENCES stores(id),
    date TEXT NOT NULL,
    sales INTEGER,
    new_sales INTEGER,
    r1 INTEGER, r2 INTEGER, r3 INTEGER, r4 INTEGER,
    UNIQUE (store_id, date)
  )`,
  "new_repeat_daily table",
);
tryExec(
  `CREATE INDEX IF NOT EXISTS idx_new_repeat_daily_store_date ON new_repeat_daily(store_id, date)`,
  "idx_new_repeat_daily_store_date",
);
console.log("[migrate-v4] done");
