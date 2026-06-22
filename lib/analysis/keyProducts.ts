/**
 * 主力商品判定（論点1）
 *
 * ルール:
 *   1. 対象月の商品別売上を取得し、売上の高い順にソート
 *   2. TOP20 AND 累積80%カバー の AND 条件を満たす商品集合を主力とする
 *   3. 月初の特殊処理: 対象月の累積売上が「前月日次平均 × 20%」未満の場合、
 *      判定対象を「前月の主力商品」に切り替える（おおむね月の6日以前で発動）
 */
import { getDb } from "../db";

export type KeyProduct = {
  product_id: number;
  product_code: string;
  name: string;
  category: string | null;
  sales: number;
  access: number;
  cvr: number;          // 0-1
  avg_price: number;
  orders: number;
  new_orders: number | null;
  repeat_orders: number | null;
};

type ProductRow = {
  id: number;
  product_code: string;
  name: string;
  category: string | null;
  sales: number | null;
  access: number | null;
  cvr: number | null;
  orders: number | null;
  new_orders: number | null;
  repeat_orders: number | null;
};

function fetchByMonth(storeId: number, yearMonth: string): KeyProduct[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT p.id, p.product_code, p.name, p.category,
              mp.sales, mp.access, mp.cvr, mp.orders, mp.new_orders, mp.repeat_orders
       FROM products p
       LEFT JOIN monthly_product mp ON mp.product_id = p.id AND mp.year_month = ?
       WHERE p.store_id = ? AND mp.sales IS NOT NULL`,
    )
    .all(yearMonth, storeId) as ProductRow[];

  return rows.map((r) => {
    const cvr = (r.cvr ?? 0) / 100;
    const access = r.access ?? 0;
    const sales = r.sales ?? 0;
    const orders = r.orders ?? Math.round(access * cvr);
    const avg_price = orders > 0 ? Math.round(sales / orders) : 0;
    return {
      product_id: r.id,
      product_code: r.product_code,
      name: r.name,
      category: r.category,
      sales,
      access,
      cvr,
      avg_price,
      orders,
      new_orders: r.new_orders,
      repeat_orders: r.repeat_orders,
    };
  });
}

function previousYearMonth(yearMonth: string): string {
  const [y, m] = yearMonth.split("-").map(Number);
  const prev = m === 1 ? { y: y - 1, m: 12 } : { y, m: m - 1 };
  return `${prev.y}-${String(prev.m).padStart(2, "0")}`;
}

function prevMonthDailyAvg(storeId: number, yearMonth: string): number {
  const prev = previousYearMonth(yearMonth);
  const [py, pm] = prev.split("-").map(Number);
  const start = `${py}-${String(pm).padStart(2, "0")}-01`;
  const end = `${py}-${String(pm).padStart(2, "0")}-${String(new Date(py, pm, 0).getDate()).padStart(2, "0")}`;
  const db = getDb();
  const row = db
    .prepare(
      `SELECT COALESCE(SUM(sales), 0) AS total, COUNT(*) AS days
       FROM daily_overall
       WHERE store_id = ? AND date BETWEEN ? AND ? AND sales IS NOT NULL`,
    )
    .get(storeId, start, end) as { total: number; days: number };
  if (!row.days) return 0;
  return row.total / row.days;
}

function currentMonthAccumulated(storeId: number, yearMonth: string): number {
  const [y, m] = yearMonth.split("-").map(Number);
  const start = `${y}-${String(m).padStart(2, "0")}-01`;
  const lastDay = new Date(y, m, 0).getDate();
  const end = `${y}-${String(m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  const db = getDb();
  const row = db
    .prepare(
      `SELECT COALESCE(SUM(sales), 0) AS total
       FROM daily_overall
       WHERE store_id = ? AND date BETWEEN ? AND ? AND sales IS NOT NULL`,
    )
    .get(storeId, start, end) as { total: number };
  return row.total;
}

function pickByTopAndCumulative(products: KeyProduct[]): KeyProduct[] {
  const sorted = [...products].sort((a, b) => b.sales - a.sales);
  const total = sorted.reduce((s, p) => s + p.sales, 0);
  if (total === 0) return [];
  const threshold = total * 0.8;

  const result: KeyProduct[] = [];
  let cum = 0;
  for (const p of sorted) {
    result.push(p);
    cum += p.sales;
    // 累積80%カバー かつ TOP20以内 の AND
    if (result.length >= 20 && cum >= threshold) break;
  }
  // 「両方を満たした商品集合」= TOP20の中で、累積80%を構成する範囲
  // 実装：TOP20 を取り、その中から累積80%を超える地点で打ち切る
  const top20 = sorted.slice(0, 20);
  const top20Total = top20.reduce((s, p) => s + p.sales, 0);
  const top20Threshold = top20Total * 0.8;
  let cum2 = 0;
  const out: KeyProduct[] = [];
  for (const p of top20) {
    out.push(p);
    cum2 += p.sales;
    if (cum2 >= top20Threshold) break;
  }
  return out;
}

export type KeyProductsResult = {
  products: KeyProduct[];
  sourceMonth: string;       // 実際にデータを参照した月（月初フォールバック時は前月）
  isEarlyMonthFallback: boolean;
  reason: string;
};

export function getKeyProducts(storeId: number, yearMonth: string): KeyProductsResult {
  const accumulated = currentMonthAccumulated(storeId, yearMonth);
  const prevAvg = prevMonthDailyAvg(storeId, yearMonth);
  const isEarly = prevAvg > 0 && accumulated < prevAvg * 20 * 0.2; // 前月平均×20日×20% 未満

  if (isEarly) {
    const prev = previousYearMonth(yearMonth);
    const prods = fetchByMonth(storeId, prev);
    return {
      products: pickByTopAndCumulative(prods),
      sourceMonth: prev,
      isEarlyMonthFallback: true,
      reason: "対象月の累積売上が前月平均の20%未満のため、前月の主力商品で代替",
    };
  }

  const prods = fetchByMonth(storeId, yearMonth);
  return {
    products: pickByTopAndCumulative(prods),
    sourceMonth: yearMonth,
    isEarlyMonthFallback: false,
    reason: "TOP20 かつ 累積80%カバー の主力商品集合",
  };
}
