import { getDb } from "../db";

/** TDA/CPA の日次推移（折れ線グラフ用） */
export type OtherAdsDailyPoint = {
  date: string;        // YYYY-MM-DD
  cost: number;
  sales: number;
  roas: number | null; // %
};

/** 指定月の ad_type 別 日次推移 */
export function getOtherAdsDailyForMonth(storeId: number, yearMonth: string, adType: string): OtherAdsDailyPoint[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT date,
              COALESCE(cost, 0) AS cost,
              COALESCE(sales, 0) AS sales
       FROM other_ads_daily
       WHERE store_id = ? AND ad_type = ? AND substr(date, 1, 7) = ?
       ORDER BY date ASC`,
    )
    .all(storeId, adType, yearMonth) as Array<{ date: string; cost: number; sales: number }>;
  return rows.map((r) => ({
    date: r.date,
    cost: r.cost,
    sales: r.sales,
    roas: r.cost > 0 ? (r.sales / r.cost) * 100 : null,
  }));
}

export type OtherAdsMonthly = {
  ad_type: string;
  impressions: number;
  clicks: number;
  cost: number;
  sales: number;
  roas: number; // %
  orders?: number; // other_ads_daily に orders カラムが無い場合 undefined（呼び出し側で ?? 0 で扱う）
};

/** 指定月（YYYY-MM）の TDA/CPA 合計を ad_type 別に返す */
export function getOtherAdsMonthly(storeId: number, yearMonth: string): OtherAdsMonthly[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT ad_type,
              COALESCE(SUM(impressions),0) AS impressions,
              COALESCE(SUM(clicks),0)      AS clicks,
              COALESCE(SUM(cost),0)        AS cost,
              COALESCE(SUM(sales),0)       AS sales
       FROM other_ads_daily
       WHERE store_id = ? AND substr(date, 1, 7) = ?
       GROUP BY ad_type
       ORDER BY ad_type`,
    )
    .all(storeId, yearMonth) as Array<{ ad_type: string; impressions: number; clicks: number; cost: number; sales: number }>;
  return rows.map((r) => ({
    ...r,
    roas: r.cost > 0 ? (r.sales / r.cost) * 100 : 0,
  }));
}
