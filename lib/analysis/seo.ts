/**
 * SEO・その他チャネル詳細分析（T-SEO1〜4）
 *
 * 残差ロジック:
 *   SEO・その他売上_商品i = max(0, 全体売上_商品i − 広告売上_商品i − アフィリ売上_商品i)
 *   SEO・その他アクセス_商品i = max(0, 全体アクセス_商品i − 広告クリック_商品i)
 *   ※ アフィリは商品別アクセス取得不可
 */
import { getDb } from "../db";

export type SeoMonthlyPoint = {
  ym: string;
  overall_sales: number;
  ad_sales: number;
  affiliate_sales: number;
  seo_sales: number;
};

export function getSeoMonthlySeries(storeId: number, monthsBack: number = 12): SeoMonthlyPoint[] {
  const db = getDb();
  // 各月の合計を chain で取得
  const rows = db
    .prepare(
      `WITH months AS (
         SELECT DISTINCT year_month AS ym FROM monthly_product WHERE store_id = ?
       ),
       overall AS (
         SELECT year_month AS ym, SUM(sales) AS sales FROM monthly_product WHERE store_id = ? GROUP BY year_month
       ),
       ads AS (
         SELECT substr(period_start, 1, 7) AS ym, SUM(sales) AS sales FROM rpp_item WHERE store_id = ? GROUP BY substr(period_start, 1, 7)
       ),
       aff AS (
         SELECT substr(date, 1, 7) AS ym, SUM(sales) AS sales FROM affiliate_daily WHERE store_id = ? GROUP BY substr(date, 1, 7)
       )
       SELECT m.ym,
              COALESCE(o.sales, 0)  AS overall_sales,
              COALESCE(a.sales, 0)  AS ad_sales,
              COALESCE(f.sales, 0)  AS affiliate_sales
       FROM months m
       LEFT JOIN overall o ON o.ym = m.ym
       LEFT JOIN ads a ON a.ym = m.ym
       LEFT JOIN aff f ON f.ym = m.ym
       ORDER BY m.ym DESC
       LIMIT ?`,
    )
    .all(storeId, storeId, storeId, storeId, monthsBack) as Array<{
    ym: string;
    overall_sales: number;
    ad_sales: number;
    affiliate_sales: number;
  }>;
  return rows
    .map((r) => ({
      ...r,
      seo_sales: Math.max(0, r.overall_sales - r.ad_sales - r.affiliate_sales),
    }))
    .sort((a, b) => a.ym.localeCompare(b.ym));
}

export type SeoProductRow = {
  product_id: number;
  product_code: string;
  name: string;
  overall_sales: number;
  ad_sales: number;
  affiliate_sales: number;
  seo_sales: number;
  overall_access: number;
  ad_access: number;
  seo_access: number;            // 残差（アフィリのアクセスは取得不可）
  yoy_seo_sales: number | null;  // 前年同月との比較
};

function lastYM(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return `${y - 1}-${String(m).padStart(2, "0")}`;
}

export function getSeoProductTop(storeId: number, yearMonth: string, limit: number = 50): SeoProductRow[] {
  const db = getDb();
  const lyYM = lastYM(yearMonth);
  const [y, m] = yearMonth.split("-").map(Number);
  const periodStart = `${y}-${String(m).padStart(2, "0")}-01`;
  const lyStart = `${y - 1}-${String(m).padStart(2, "0")}-01`;

  const rows = db
    .prepare(
      `WITH this_overall AS (
         SELECT mp.product_id, mp.sales, mp.access
         FROM monthly_product mp WHERE mp.store_id = ? AND mp.year_month = ?
       ),
       last_overall AS (
         SELECT mp.product_id, mp.sales
         FROM monthly_product mp WHERE mp.store_id = ? AND mp.year_month = ?
       ),
       this_ad AS (
         SELECT product_code, SUM(sales) AS sales, SUM(clicks) AS clicks
         FROM rpp_item WHERE store_id = ? AND period_start = ? GROUP BY product_code
       ),
       last_ad AS (
         SELECT product_code, SUM(sales) AS sales
         FROM rpp_item WHERE store_id = ? AND period_start = ? GROUP BY product_code
       ),
       this_aff AS (
         SELECT product_code, SUM(sales) AS sales
         FROM affiliate_daily WHERE store_id = ? AND substr(date, 1, 7) = ? GROUP BY product_code
       ),
       last_aff AS (
         SELECT product_code, SUM(sales) AS sales
         FROM affiliate_daily WHERE store_id = ? AND substr(date, 1, 7) = ? GROUP BY product_code
       )
       SELECT p.id AS product_id, p.product_code, p.name,
              COALESCE(t.sales, 0)   AS overall_sales,
              COALESCE(t.access, 0)  AS overall_access,
              COALESCE(ta.sales, 0)  AS ad_sales,
              COALESCE(ta.clicks, 0) AS ad_access,
              COALESCE(tf.sales, 0)  AS affiliate_sales,
              COALESCE(l.sales, 0)   AS last_overall_sales,
              COALESCE(la.sales, 0)  AS last_ad_sales,
              COALESCE(lf.sales, 0)  AS last_aff_sales
       FROM products p
       LEFT JOIN this_overall t ON t.product_id = p.id
       LEFT JOIN last_overall l ON l.product_id = p.id
       LEFT JOIN this_ad ta ON ta.product_code = p.product_code
       LEFT JOIN last_ad la ON la.product_code = p.product_code
       LEFT JOIN this_aff tf ON tf.product_code = p.product_code
       LEFT JOIN last_aff lf ON lf.product_code = p.product_code
       WHERE p.store_id = ? AND t.sales IS NOT NULL`,
    )
    .all(
      storeId, yearMonth,
      storeId, lyYM,
      storeId, periodStart,
      storeId, lyStart,
      storeId, yearMonth,
      storeId, lyYM,
      storeId,
    ) as Array<{
    product_id: number;
    product_code: string;
    name: string;
    overall_sales: number;
    overall_access: number;
    ad_sales: number;
    ad_access: number;
    affiliate_sales: number;
    last_overall_sales: number;
    last_ad_sales: number;
    last_aff_sales: number;
  }>;

  return rows
    .map((r) => {
      const seoSales = Math.max(0, r.overall_sales - r.ad_sales - r.affiliate_sales);
      const seoAccess = Math.max(0, r.overall_access - r.ad_access);
      const lastSeo = Math.max(0, r.last_overall_sales - r.last_ad_sales - r.last_aff_sales);
      return {
        product_id: r.product_id,
        product_code: r.product_code,
        name: r.name,
        overall_sales: r.overall_sales,
        ad_sales: r.ad_sales,
        affiliate_sales: r.affiliate_sales,
        seo_sales: seoSales,
        overall_access: r.overall_access,
        ad_access: r.ad_access,
        seo_access: seoAccess,
        yoy_seo_sales: lastSeo > 0 ? (seoSales - lastSeo) / lastSeo : null,
      };
    })
    .sort((a, b) => b.seo_sales - a.seo_sales)
    .slice(0, limit);
}

/**
 * 「楽天検索順位の確認が必要な商品」：
 * SEOアクセスが昨対で大きく低下している主力商品（広告維持・アフィリ維持にもかかわらず）
 */
export type SeoCheckCandidate = {
  product_code: string;
  name: string;
  this_overall_access: number;
  last_overall_access: number;
  yoy_access: number;
  ad_access_this: number;
  ad_access_last: number;
  ad_kept: boolean;          // 広告アクセスが維持または増加していれば true
  reason: string;
};

/**
 * 商品の月次アクセス推移（過去 N ヶ月、当月を含む）
 * Phase 12-a / F: スパークライン用。値が存在しない月は null（スパークライン側で穴埋め）。
 */
export function getProductMonthlyAccessSeries(
  storeId: number, productCode: string, yearMonth: string, months: number = 6,
): { labels: string[]; values: (number | null)[] } {
  const db = getDb();
  const [y, m] = yearMonth.split("-").map(Number);
  const labels: string[] = [];
  const values: (number | null)[] = [];
  const stmt = db.prepare(
    `SELECT mp.access AS access
     FROM monthly_product mp
     JOIN products p ON p.id = mp.product_id
     WHERE mp.store_id = ? AND p.product_code = ? AND mp.year_month = ?`,
  );
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(y, m - 1 - i, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    labels.push(ym);
    const row = stmt.get(storeId, productCode, ym) as { access: number | null } | undefined;
    values.push(row?.access ?? null);
  }
  return { labels, values };
}

export function getSeoCheckCandidates(storeId: number, yearMonth: string): SeoCheckCandidate[] {
  const db = getDb();
  const lyYM = lastYM(yearMonth);
  const [y, m] = yearMonth.split("-").map(Number);
  const periodStart = `${y}-${String(m).padStart(2, "0")}-01`;
  const lyStart = `${y - 1}-${String(m).padStart(2, "0")}-01`;

  const rows = db
    .prepare(
      `SELECT p.product_code, p.name,
              COALESCE(t.access, 0) AS this_access,
              COALESCE(l.access, 0) AS last_access,
              COALESCE(ta.clicks, 0) AS ad_this,
              COALESCE(la.clicks, 0) AS ad_last
       FROM products p
       LEFT JOIN monthly_product t ON t.product_id = p.id AND t.year_month = ?
       LEFT JOIN monthly_product l ON l.product_id = p.id AND l.year_month = ?
       LEFT JOIN (SELECT product_code, SUM(clicks) AS clicks FROM rpp_item WHERE store_id = ? AND period_start = ? GROUP BY product_code) ta ON ta.product_code = p.product_code
       LEFT JOIN (SELECT product_code, SUM(clicks) AS clicks FROM rpp_item WHERE store_id = ? AND period_start = ? GROUP BY product_code) la ON la.product_code = p.product_code
       WHERE p.store_id = ? AND t.access IS NOT NULL AND l.access IS NOT NULL AND l.access > 100`,
    )
    .all(yearMonth, lyYM, storeId, periodStart, storeId, lyStart, storeId) as Array<{
    product_code: string;
    name: string;
    this_access: number;
    last_access: number;
    ad_this: number;
    ad_last: number;
  }>;

  return rows
    .map((r) => {
      const yoy_access = (r.this_access - r.last_access) / r.last_access;
      const ad_kept = r.ad_last === 0 || r.ad_this >= r.ad_last * 0.85;
      return { product_code: r.product_code, name: r.name, this_overall_access: r.this_access, last_overall_access: r.last_access, yoy_access, ad_access_this: r.ad_this, ad_access_last: r.ad_last, ad_kept, reason: "" };
    })
    .filter((r) => r.yoy_access <= -0.15 && r.ad_kept)
    .map((r) => ({ ...r, reason: `全体アクセス ${(r.yoy_access * 100).toFixed(1)}%（広告は維持） → SEO/オーガニック起因の可能性` }))
    .sort((a, b) => a.yoy_access - b.yoy_access)
    .slice(0, 20);
}
