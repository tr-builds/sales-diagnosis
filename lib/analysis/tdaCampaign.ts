import { getDb } from "../db";

export type TdaCampaignRow = {
  campaign_id: string;
  campaign_name: string;
  impressions: number;
  cost: number;
  clicks: number;
  ctr: number | null;
  cpc: number | null;
  orders: number;
  sales: number;
  roas: number | null;
  new_orders: number;
  new_sales: number;
  existing_orders: number;
  existing_sales: number;
};

/** 指定月（YYYY-MM）の TDA キャンペーン別実績を返す（売上降順） */
export function getTdaCampaignsForMonth(storeId: number, yearMonth: string): TdaCampaignRow[] {
  const db = getDb();
  const start = `${yearMonth}-01`;
  return db
    .prepare(
      `SELECT campaign_id,
              campaign_name,
              COALESCE(impressions, 0) AS impressions,
              COALESCE(cost, 0) AS cost,
              COALESCE(clicks, 0) AS clicks,
              ctr, cpc,
              COALESCE(orders, 0) AS orders,
              COALESCE(sales, 0) AS sales,
              roas,
              COALESCE(new_orders, 0) AS new_orders,
              COALESCE(new_sales, 0) AS new_sales,
              COALESCE(existing_orders, 0) AS existing_orders,
              COALESCE(existing_sales, 0) AS existing_sales
       FROM tda_campaign_period
       WHERE store_id = ? AND period_start = ?
       ORDER BY sales DESC`,
    )
    .all(storeId, start) as TdaCampaignRow[];
}
