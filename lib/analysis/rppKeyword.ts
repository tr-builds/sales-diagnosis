import { getDb } from "../db";

export type RppKeywordPerformance = {
  keyword: string;
  product_code: string | null;
  bid_price: number | null;
  clicks: number;
  cost: number;
  sales: number;
  orders: number;
  cvr: number | null;
  roas: number | null;
};

/**
 * 指定商品の KW 別 RPP パフォーマンス（売上降順）
 * 期間は yearMonth の月内に重なる period をすべて集計
 */
export function getKeywordsByProduct(storeId: number, productCode: string, yearMonth: string): RppKeywordPerformance[] {
  const db = getDb();
  const start = `${yearMonth}-01`;
  return db
    .prepare(
      `SELECT keyword,
              product_code,
              MAX(bid_price) AS bid_price,
              SUM(COALESCE(clicks, 0)) AS clicks,
              SUM(COALESCE(cost, 0)) AS cost,
              SUM(COALESCE(sales, 0)) AS sales,
              SUM(COALESCE(orders, 0)) AS orders,
              CASE WHEN SUM(COALESCE(clicks, 0)) > 0
                THEN (SUM(COALESCE(orders, 0)) * 100.0) / SUM(COALESCE(clicks, 0))
                ELSE NULL END AS cvr,
              CASE WHEN SUM(COALESCE(cost, 0)) > 0
                THEN (SUM(COALESCE(sales, 0)) * 100.0) / SUM(COALESCE(cost, 0))
                ELSE NULL END AS roas
       FROM rpp_keyword
       WHERE store_id = ? AND product_code = ? AND period_start LIKE ?
       GROUP BY keyword, product_code
       HAVING clicks > 0 OR sales > 0
       ORDER BY sales DESC`,
    )
    .all(storeId, productCode, `${yearMonth}%`) as RppKeywordPerformance[];
}

/** /ads 全体用：当月の KW × 商品 クロスデータ */
export function getKwProductCrossForMonth(storeId: number, yearMonth: string, limit: number = 50): RppKeywordPerformance[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT keyword,
              product_code,
              MAX(bid_price) AS bid_price,
              SUM(COALESCE(clicks, 0)) AS clicks,
              SUM(COALESCE(cost, 0)) AS cost,
              SUM(COALESCE(sales, 0)) AS sales,
              SUM(COALESCE(orders, 0)) AS orders,
              CASE WHEN SUM(COALESCE(clicks, 0)) > 0
                THEN (SUM(COALESCE(orders, 0)) * 100.0) / SUM(COALESCE(clicks, 0))
                ELSE NULL END AS cvr,
              CASE WHEN SUM(COALESCE(cost, 0)) > 0
                THEN (SUM(COALESCE(sales, 0)) * 100.0) / SUM(COALESCE(cost, 0))
                ELSE NULL END AS roas
       FROM rpp_keyword
       WHERE store_id = ? AND period_start LIKE ? AND product_code IS NOT NULL
       GROUP BY keyword, product_code
       HAVING cost > 0
       ORDER BY cost DESC
       LIMIT ?`,
    )
    .all(storeId, `${yearMonth}%`, limit) as RppKeywordPerformance[];
}
