import fs from "node:fs";
import path from "node:path";
import { getDb } from "./index";

export function initSchema() {
  const db = getDb();
  const schemaPath = path.join(process.cwd(), "lib/db/schema.sql");
  const schema = fs.readFileSync(schemaPath, "utf-8");
  db.exec(schema);
}

export function ensureStore(name: string, rakutenShopCode?: string): number {
  const db = getDb();
  const existing = db
    .prepare("SELECT id FROM stores WHERE name = ?")
    .get(name) as { id: number } | undefined;
  if (existing) return existing.id;
  const result = db
    .prepare("INSERT INTO stores (name, rakuten_shop_code) VALUES (?, ?)")
    .run(name, rakutenShopCode ?? null);
  return Number(result.lastInsertRowid);
}
