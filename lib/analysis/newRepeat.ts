import { getDb } from "../db";

export type NewRepeatMonthly = {
  sales: number;       // 当月合計売上（new+r1..r4）
  new_sales: number;   // 新規顧客売上
  repeat_sales: number; // r1+r2+r3+r4
  new_ratio: number;    // %
  repeat_ratio: number; // %
  r1: number; r2: number; r3: number; r4: number;
};

export function getNewRepeatMonthly(storeId: number, yearMonth: string): NewRepeatMonthly {
  const db = getDb();
  const r = db
    .prepare(
      `SELECT COALESCE(SUM(sales),0) AS sales,
              COALESCE(SUM(new_sales),0) AS new_sales,
              COALESCE(SUM(r1),0) AS r1,
              COALESCE(SUM(r2),0) AS r2,
              COALESCE(SUM(r3),0) AS r3,
              COALESCE(SUM(r4),0) AS r4
       FROM new_repeat_daily
       WHERE store_id = ? AND substr(date, 1, 7) = ?`,
    )
    .get(storeId, yearMonth) as { sales: number; new_sales: number; r1: number; r2: number; r3: number; r4: number };
  const repeat_sales = r.r1 + r.r2 + r.r3 + r.r4;
  const total = r.new_sales + repeat_sales;
  return {
    ...r,
    repeat_sales,
    new_ratio: total > 0 ? (r.new_sales / total) * 100 : 0,
    repeat_ratio: total > 0 ? (repeat_sales / total) * 100 : 0,
  };
}

/** 月内日次の新規/リピート売上推移 */
export type NewRepeatDailyPoint = {
  date: string;
  new_sales: number;
  r1: number; r2: number; r3: number; r4: number;
};

export function getNewRepeatDailyForMonth(storeId: number, yearMonth: string): NewRepeatDailyPoint[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT date,
              COALESCE(new_sales,0) AS new_sales,
              COALESCE(r1,0) AS r1, COALESCE(r2,0) AS r2, COALESCE(r3,0) AS r3, COALESCE(r4,0) AS r4
       FROM new_repeat_daily
       WHERE store_id = ? AND substr(date, 1, 7) = ?
       ORDER BY date ASC`,
    )
    .all(storeId, yearMonth) as NewRepeatDailyPoint[];
}

/** 商品別の新規/リピート購入件数ランキング（monthly_product から）
 *  当月 + 昨年同月を返し、昨対も計算する。
 */
export type ProductNewRepeatRow = {
  product_code: string;
  name: string;
  sales: number;
  new_orders: number;
  repeat_orders: number;
  total_orders: number;
  new_ratio: number;        // 0..1
  // 昨年
  lastNewOrders: number;
  lastRepeatOrders: number;
  yoyNew: number | null;    // 件数昨対（小数）
  yoyRepeat: number | null;
};

export function getProductNewRepeatRanking(storeId: number, yearMonth: string): ProductNewRepeatRow[] {
  const db = getDb();
  const [y, m] = yearMonth.split("-").map(Number);
  const lyYM = `${y - 1}-${String(m).padStart(2, "0")}`;
  const rows = db
    .prepare(
      `SELECT p.product_code, p.name,
              COALESCE(t.sales, 0) AS sales,
              COALESCE(t.new_orders, 0) AS new_orders,
              COALESCE(t.repeat_orders, 0) AS repeat_orders,
              COALESCE(l.new_orders, 0) AS last_new,
              COALESCE(l.repeat_orders, 0) AS last_repeat
       FROM products p
       LEFT JOIN monthly_product t ON t.product_id = p.id AND t.year_month = ?
       LEFT JOIN monthly_product l ON l.product_id = p.id AND l.year_month = ?
       WHERE p.store_id = ? AND (t.new_orders > 0 OR t.repeat_orders > 0)`,
    )
    .all(yearMonth, lyYM, storeId) as Array<{
      product_code: string; name: string | null; sales: number;
      new_orders: number; repeat_orders: number;
      last_new: number; last_repeat: number;
    }>;
  return rows.map((r) => {
    const total = r.new_orders + r.repeat_orders;
    const ratio = (a: number, b: number) => (b === 0 ? null : (a - b) / b);
    return {
      product_code: r.product_code,
      name: r.name ?? r.product_code,
      sales: r.sales,
      new_orders: r.new_orders,
      repeat_orders: r.repeat_orders,
      total_orders: total,
      new_ratio: total > 0 ? r.new_orders / total : 0,
      lastNewOrders: r.last_new,
      lastRepeatOrders: r.last_repeat,
      yoyNew: ratio(r.new_orders, r.last_new),
      yoyRepeat: ratio(r.repeat_orders, r.last_repeat),
    };
  });
}
