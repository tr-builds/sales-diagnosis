import Database from "better-sqlite3";
import path from "node:path";
import fs from "node:fs";

// SALES_DIAG_DB で DB ファイル名を切替（マルチテナント／サンプル用）
// 例: SALES_DIAG_DB=sales-diagnosis-sample.db でサンプル商店サンプル
const DB_DIR = path.join(process.cwd(), "data");
const DB_NAME = process.env.SALES_DIAG_DB || "sales-diagnosis.db";
const DB_PATH = path.isAbsolute(DB_NAME) ? DB_NAME : path.join(DB_DIR, DB_NAME);

let _db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (_db) return _db;
  fs.mkdirSync(DB_DIR, { recursive: true });
  _db = new Database(DB_PATH);
  _db.pragma("journal_mode = WAL");
  _db.pragma("foreign_keys = ON");
  return _db;
}

export function closeDb() {
  if (_db) {
    _db.close();
    _db = null;
  }
}
