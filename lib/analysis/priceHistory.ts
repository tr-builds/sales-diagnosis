import { getDb } from "../db";

export type ProductPriceSnapshot = {
  snapshot_date: string;
  price: number;
};

export function getProductPriceHistory(storeId: number, productCode: string): ProductPriceSnapshot[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT snapshot_date, price
       FROM price_history
       WHERE store_id = ? AND product_code = ?
       ORDER BY snapshot_date DESC`,
    )
    .all(storeId, productCode) as ProductPriceSnapshot[];
}

/** 価格変動が検知された場合のメッセージ */
export function priceChangeInsight(history: ProductPriceSnapshot[]): string | null {
  if (history.length < 2) return null;
  const sorted = [...history].sort((a, b) => a.snapshot_date.localeCompare(b.snapshot_date));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (first.price === last.price) return null;
  const diff = last.price - first.price;
  const pct = (diff / first.price) * 100;
  const sign = diff >= 0 ? "+" : "▲";
  return `直近価格 ${last.price.toLocaleString("ja-JP")}円（${first.snapshot_date}から ${sign}${Math.abs(diff).toLocaleString("ja-JP")}円 / ${sign}${Math.abs(pct).toFixed(1)}%）`;
}
