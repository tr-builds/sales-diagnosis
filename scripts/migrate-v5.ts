/**
 * v5 スキーマ移行：
 *  - tda_campaign_period: TDA キャンペーン別 期間集計（B-4）
 *  - rpp_keyword.product_code 追加: KW × 商品 クロス分析対応（C-3）
 */
import { getDb } from "../lib/db";

const db = getDb();

function tryExec(sql: string, label: string) {
  try { db.exec(sql); console.log(`  [+] ${label}`); }
  catch (e) { console.log(`  [!] ${label}: ${(e as Error).message}`); }
}

console.log("[migrate-v5] start");

// B-4: TDA キャンペーン別
tryExec(
  `CREATE TABLE IF NOT EXISTS tda_campaign_period (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    store_id INTEGER NOT NULL REFERENCES stores(id),
    campaign_id TEXT NOT NULL,
    campaign_name TEXT,
    period_start TEXT NOT NULL,    -- YYYY-MM-DD
    period_end TEXT NOT NULL,
    impressions INTEGER,
    cost INTEGER,
    clicks INTEGER,
    ctr REAL,
    cpc INTEGER,
    vimp_cost REAL,
    orders INTEGER,
    sales INTEGER,
    roas REAL,
    new_orders INTEGER,
    new_sales INTEGER,
    existing_orders INTEGER,
    existing_sales INTEGER,
    UNIQUE (store_id, campaign_id, period_start, period_end)
  )`,
  "tda_campaign_period table",
);
tryExec(
  `CREATE INDEX IF NOT EXISTS idx_tda_camp_lookup ON tda_campaign_period(store_id, period_start)`,
  "idx_tda_camp_lookup",
);

// C-3: rpp_keyword テーブルを商品コード対応で作り直し
// 既存データを退避してテーブル再作成
console.log("  [...] rpp_keyword 再作成（商品コード対応の UNIQUE 制約に変更）");
tryExec(`DROP TABLE IF EXISTS rpp_keyword_v5_new`, "drop _new");
tryExec(
  `CREATE TABLE rpp_keyword_v5_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    store_id INTEGER NOT NULL REFERENCES stores(id),
    keyword TEXT NOT NULL,
    product_code TEXT,
    product_url TEXT,
    period_start TEXT,
    period_end TEXT,
    bid_price INTEGER,
    rank INTEGER,
    impressions INTEGER,
    clicks INTEGER,
    cost INTEGER,
    sales INTEGER,
    orders INTEGER,
    ctr REAL,
    cvr REAL,
    roas REAL,
    UNIQUE (store_id, keyword, product_code, period_start, period_end)
  )`,
  "rpp_keyword_v5_new",
);
// 既存データ転送（商品コードは NULL、KW別合算データのまま）
tryExec(
  `INSERT INTO rpp_keyword_v5_new (store_id, keyword, period_start, period_end, bid_price, rank, impressions, clicks, cost, sales, orders, ctr, cvr, roas)
   SELECT store_id, keyword, period_start, period_end, bid_price, rank, impressions, clicks, cost, sales, orders, ctr, cvr, roas
   FROM rpp_keyword`,
  "migrate existing data",
);
tryExec(`DROP TABLE rpp_keyword`, "drop old rpp_keyword");
tryExec(`ALTER TABLE rpp_keyword_v5_new RENAME TO rpp_keyword`, "rename to rpp_keyword");
tryExec(
  `CREATE INDEX IF NOT EXISTS idx_rpp_kw_product ON rpp_keyword(store_id, product_code, period_start)`,
  "idx_rpp_kw_product",
);
tryExec(
  `CREATE INDEX IF NOT EXISTS idx_rpp_kw_period ON rpp_keyword(store_id, period_start)`,
  "idx_rpp_kw_period",
);

console.log("[migrate-v5] done");
