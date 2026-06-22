/**
 * 主力商品の昨対比較（T-P3）
 */
import { getDb } from "../db";
import { getKeyProducts, type KeyProduct } from "./keyProducts";

export type KeyProductCompare = KeyProduct & {
  yoy_sales: number | null;
  yoy_access: number | null;
  yoy_cvr: number | null;
  yoy_avg_price: number | null;
  yoy_orders: number | null;
  lastYear: {
    sales: number;
    access: number;
    cvr: number;
    avg_price: number;
    orders: number;
    new_orders: number | null;
    repeat_orders: number | null;
  };
};

function prevYearYM(yearMonth: string): string {
  const [y, m] = yearMonth.split("-").map(Number);
  return `${y - 1}-${String(m).padStart(2, "0")}`;
}

function ratio(a: number, b: number): number | null {
  if (b === 0) return null;
  return (a - b) / b;
}

export function getKeyProductsCompare(storeId: number, yearMonth: string): {
  products: KeyProductCompare[];
  sourceMonth: string;
  isEarlyMonthFallback: boolean;
  reason: string;
} {
  const result = getKeyProducts(storeId, yearMonth);
  const db = getDb();

  const lastYM = prevYearYM(result.sourceMonth);
  // 全主力商品の前年同月データを一括取得
  const placeholders = result.products.map(() => "?").join(",");
  const lastYearRows: Array<{
    product_id: number;
    sales: number | null;
    access: number | null;
    cvr: number | null;
    orders: number | null;
    new_orders: number | null;
    repeat_orders: number | null;
  }> = result.products.length === 0
    ? []
    : (db
        .prepare(
          `SELECT product_id, sales, access, cvr, orders, new_orders, repeat_orders
           FROM monthly_product
           WHERE year_month = ? AND product_id IN (${placeholders})`,
        )
        .all(lastYM, ...result.products.map((p) => p.product_id)) as Array<{
        product_id: number;
        sales: number | null;
        access: number | null;
        cvr: number | null;
        orders: number | null;
        new_orders: number | null;
        repeat_orders: number | null;
      }>);
  const byId = new Map(lastYearRows.map((r) => [r.product_id, r]));

  const products: KeyProductCompare[] = result.products.map((p) => {
    const ly = byId.get(p.product_id);
    const lyCvr = (ly?.cvr ?? 0) / 100;
    const lyAccess = ly?.access ?? 0;
    const lySales = ly?.sales ?? 0;
    const lyOrders = ly?.orders ?? Math.round(lyAccess * lyCvr);
    const lyAvg = lyOrders > 0 ? Math.round(lySales / lyOrders) : 0;
    return {
      ...p,
      yoy_sales: ratio(p.sales, lySales),
      yoy_access: ratio(p.access, lyAccess),
      yoy_cvr: ratio(p.cvr, lyCvr),
      yoy_avg_price: ratio(p.avg_price, lyAvg),
      yoy_orders: ratio(p.orders, lyOrders),
      lastYear: {
        sales: lySales,
        access: lyAccess,
        cvr: lyCvr,
        avg_price: lyAvg,
        orders: lyOrders,
        new_orders: ly?.new_orders ?? null,
        repeat_orders: ly?.repeat_orders ?? null,
      },
    };
  });
  return { ...result, products };
}

/**
 * T-P2: 主力商品のうち、対象月のアクセス合計が 0 の商品を「販売停止/在庫切れ疑い」として返す
 */
export function getStoppedKeyProducts(storeId: number, yearMonth: string): KeyProductCompare[] {
  const { products } = getKeyProductsCompare(storeId, yearMonth);
  return products.filter((p) => p.access === 0);
}
