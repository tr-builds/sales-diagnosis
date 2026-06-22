import { getDb } from "../db";

export type ProductCpcRow = {
  product_code: string;
  name: string | null;
  max_cpc: number | null;
  snapshot_date: string;
  // 実績結合（直近の rpp_item）
  clicks: number | null;
  cost: number | null;
  sales: number | null;
  roas: number | null;
};

export type KeywordCpcRow = {
  keyword: string;
  bid_price: number | null;
  snapshot_date: string;
  clicks: number | null;
  cost: number | null;
  sales: number | null;
  roas: number | null;
};

export function getLatestProductCpcSettings(storeId: number, limit: number = 60): ProductCpcRow[] {
  const db = getDb();
  const rows = db
    .prepare(
      `WITH latest AS (
         SELECT product_code, MAX(snapshot_date) AS d
         FROM rpp_product_cpc_snapshot
         WHERE store_id = ?
         GROUP BY product_code
       ),
       latest_period AS (
         SELECT MAX(period_start) AS p FROM rpp_item WHERE store_id = ?
       )
       SELECT
         s.product_code,
         p.name,
         s.max_cpc,
         s.snapshot_date,
         r.clicks, r.cost, r.sales, r.roas
       FROM rpp_product_cpc_snapshot s
       JOIN latest l ON l.product_code = s.product_code AND l.d = s.snapshot_date
       LEFT JOIN products p ON p.store_id = s.store_id AND p.product_code = s.product_code
       LEFT JOIN rpp_item r
         ON r.store_id = s.store_id
         AND r.product_code = s.product_code
         AND r.period_start = (SELECT p FROM latest_period)
       WHERE s.store_id = ?
       ORDER BY COALESCE(r.sales, 0) DESC, s.max_cpc DESC
       LIMIT ?`,
    )
    .all(storeId, storeId, storeId, limit) as ProductCpcRow[];
  return rows;
}

export function getLatestKeywordCpcSettings(storeId: number, limit: number = 60): KeywordCpcRow[] {
  const db = getDb();
  const rows = db
    .prepare(
      `WITH latest AS (
         SELECT keyword, MAX(snapshot_date) AS d
         FROM rpp_keyword_cpc_snapshot
         WHERE store_id = ?
         GROUP BY keyword
       ),
       latest_period AS (
         SELECT MAX(period_start) AS p FROM rpp_keyword WHERE store_id = ?
       )
       SELECT
         s.keyword,
         s.bid_price,
         s.snapshot_date,
         r.clicks, r.cost, r.sales, r.roas
       FROM rpp_keyword_cpc_snapshot s
       JOIN latest l ON l.keyword = s.keyword AND l.d = s.snapshot_date
       LEFT JOIN rpp_keyword r
         ON r.store_id = s.store_id
         AND r.keyword = s.keyword
         AND r.period_start = (SELECT p FROM latest_period)
       WHERE s.store_id = ?
       ORDER BY COALESCE(r.sales, 0) DESC, s.bid_price DESC
       LIMIT ?`,
    )
    .all(storeId, storeId, storeId, limit) as KeywordCpcRow[];
  return rows;
}

export function hasCpcSnapshots(storeId: number): boolean {
  const db = getDb();
  const r = db.prepare(`SELECT COUNT(*) AS c FROM rpp_product_cpc_snapshot WHERE store_id = ?`).get(storeId) as { c: number };
  return r.c > 0;
}
