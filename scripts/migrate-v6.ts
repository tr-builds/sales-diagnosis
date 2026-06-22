/**
 * v6 スキーマ移行：
 *  - access_source_daily: 流入元別 日次アクセス（C-1）
 *  - access_keyword_daily: 検索KW別 日次アクセス（C-1 拡張）
 *
 * 楽天 RMS「店舗カルテ → アクセス分析 → 集客元別 / 検索KW別」の CSV を取り込む。
 */
import { getDb } from "../lib/db";

const db = getDb();
function tryExec(sql: string, label: string) {
  try { db.exec(sql); console.log(`  [+] ${label}`); }
  catch (e) { console.log(`  [!] ${label}: ${(e as Error).message}`); }
}

console.log("[migrate-v6] start");

// 流入元別 日次アクセス
tryExec(
  `CREATE TABLE IF NOT EXISTS access_source_daily (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    store_id INTEGER NOT NULL REFERENCES stores(id),
    date TEXT NOT NULL,
    source TEXT NOT NULL,         -- '楽天検索' / 'カテゴリ' / '楽天TOP' / 'メルマガ' / '直接' / 'その他'
    access INTEGER,                -- アクセス数
    unique_access INTEGER,         -- ユニークアクセス（取れれば）
    UNIQUE (store_id, date, source)
  )`,
  "access_source_daily table",
);
tryExec(
  `CREATE INDEX IF NOT EXISTS idx_access_source_date ON access_source_daily(store_id, date)`,
  "idx_access_source_date",
);

// 検索KW別 日次アクセス（楽天検索内KWの流入詳細）
tryExec(
  `CREATE TABLE IF NOT EXISTS access_keyword_daily (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    store_id INTEGER NOT NULL REFERENCES stores(id),
    date TEXT NOT NULL,
    keyword TEXT NOT NULL,
    access INTEGER,
    UNIQUE (store_id, date, keyword)
  )`,
  "access_keyword_daily table",
);
tryExec(
  `CREATE INDEX IF NOT EXISTS idx_access_kw_date ON access_keyword_daily(store_id, date)`,
  "idx_access_kw_date",
);

console.log("[migrate-v6] done");
