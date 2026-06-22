import { getDb } from "../db";

export type RppItemRow = {
  product_id: number | null;
  product_code: string;
  name: string | null;
  period_start: string;
  period_end: string;
  bid_price: number | null;
  clicks: number | null;
  cost: number | null;
  sales: number | null;
  orders: number | null;
  ctr: number | null;
  cvr: number | null;
  roas: number | null;
};

export type RppItemCompare = {
  product_code: string;
  name: string;
  thisYear: RppItemRow | null;
  lastYear: RppItemRow | null;
  yoyClicks: number | null;
  yoyCost: number | null;
  yoySales: number | null;
  yoyRoas: number | null;
};

function shiftPeriodByYear(periodStart: string, years: number) {
  const d = new Date(periodStart);
  d.setFullYear(d.getFullYear() + years);
  return d.toISOString().slice(0, 10);
}

function ratio(a: number | null | undefined, b: number | null | undefined): number | null {
  if (a == null || b == null || b === 0) return null;
  return (a - b) / b;
}

export function getRppItemsForPeriod(storeId: number, periodStart: string): RppItemRow[] {
  // 同じ period_start に対して月内スナップショット（period_end 違い）が複数 import される運用のため、
  // 最新 period_end の行のみを採用して二重集計を防ぐ。
  const db = getDb();
  return db
    .prepare(
      `SELECT r.product_id, r.product_code, p.name,
              r.period_start, r.period_end,
              r.bid_price, r.clicks, r.cost, r.sales, r.orders, r.ctr, r.cvr, r.roas
       FROM rpp_item r
       LEFT JOIN products p ON p.product_code = r.product_code AND p.store_id = r.store_id
       WHERE r.store_id = ? AND r.period_start = ?
         AND r.period_end = (
           SELECT MAX(period_end) FROM rpp_item
           WHERE store_id = ? AND period_start = ?
         )
       ORDER BY r.sales DESC NULLS LAST`,
    )
    .all(storeId, periodStart, storeId, periodStart) as RppItemRow[];
}

export function getRppCompares(storeId: number, periodStart: string): RppItemCompare[] {
  const cur = getRppItemsForPeriod(storeId, periodStart);
  const prevPeriod = shiftPeriodByYear(periodStart, -1);
  const prev = getRppItemsForPeriod(storeId, prevPeriod);
  const prevMap = new Map(prev.map((r) => [r.product_code, r]));

  const codes = new Set<string>([...cur.map((r) => r.product_code), ...prev.map((r) => r.product_code)]);
  const result: RppItemCompare[] = [];
  for (const code of codes) {
    const c = cur.find((r) => r.product_code === code) ?? null;
    const p = prevMap.get(code) ?? null;
    result.push({
      product_code: code,
      name: c?.name || p?.name || code,
      thisYear: c,
      lastYear: p,
      yoyClicks: ratio(c?.clicks, p?.clicks),
      yoyCost: ratio(c?.cost, p?.cost),
      yoySales: ratio(c?.sales, p?.sales),
      yoyRoas: ratio(c?.roas, p?.roas),
    });
  }
  // 売上順
  result.sort((a, b) => (b.thisYear?.sales ?? 0) - (a.thisYear?.sales ?? 0));
  return result;
}

export type RppPeriodTotals = {
  clicks: number;
  cost: number;
  sales: number;
  orders: number;
  roas: number; // 売上 / コスト × 100
};

export function getRppPeriodTotals(storeId: number, periodStart: string): RppPeriodTotals {
  // 月内スナップショット重複対策：最新 period_end の行のみを SUM 対象にする。
  const db = getDb();
  const r = db
    .prepare(
      `SELECT COALESCE(SUM(clicks),0) AS clicks,
              COALESCE(SUM(cost),0)   AS cost,
              COALESCE(SUM(sales),0)  AS sales,
              COALESCE(SUM(orders),0) AS orders
       FROM rpp_item
       WHERE store_id = ? AND period_start = ?
         AND period_end = (
           SELECT MAX(period_end) FROM rpp_item
           WHERE store_id = ? AND period_start = ?
         )`,
    )
    .get(storeId, periodStart, storeId, periodStart) as { clicks: number; cost: number; sales: number; orders: number };
  return {
    ...r,
    roas: r.cost === 0 ? 0 : (r.sales / r.cost) * 100,
  };
}

export function getAvailableRppPeriods(storeId: number): string[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT DISTINCT period_start FROM rpp_item WHERE store_id = ? ORDER BY period_start DESC`,
    )
    .all(storeId) as Array<{ period_start: string }>;
  return rows.map((r) => r.period_start);
}

/** 両年揃っている期間（昨対比較可） */
export function getRppPeriodsWithYoY(storeId: number): string[] {
  const all = getAvailableRppPeriods(storeId);
  const set = new Set(all);
  return all.filter((p) => set.has(shiftPeriodByYear(p, -1)));
}

/**
 * 日次 RPP データ（ROAS 日次推移グラフ用）
 * 指定した period_start を含む月内日次 + 昨年同月の同日付の組を返す。
 * 日付は今期軸 (YYYY-MM-DD 文字列) で揃え、未到来日は null。
 */
export type RppDailyPoint = {
  date: string;       // 今期日付（YYYY-MM-DD）
  curSales: number | null;
  curCost: number | null;
  curRoas: number | null;
  lyDate: string;     // 昨年同日
  lySales: number | null;
  lyCost: number | null;
  lyRoas: number | null;
};

export function getRppDailySeriesForMonth(storeId: number, periodStart: string): RppDailyPoint[] {
  const db = getDb();
  const ym = periodStart.slice(0, 7); // YYYY-MM
  const [y, m] = ym.split("-").map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const points: RppDailyPoint[] = [];
  const lyYm = `${y - 1}-${String(m).padStart(2, "0")}`;
  const today = new Date().toISOString().slice(0, 10);

  for (let d = 1; d <= daysInMonth; d++) {
    const dd = String(d).padStart(2, "0");
    const curDate = `${ym}-${dd}`;
    const lyDate = `${lyYm}-${dd}`;

    const cur = db.prepare(`SELECT cost, sales FROM rpp_daily WHERE store_id = ? AND date = ?`).get(storeId, curDate) as { cost: number | null; sales: number | null } | undefined;
    const ly = db.prepare(`SELECT cost, sales FROM rpp_daily WHERE store_id = ? AND date = ?`).get(storeId, lyDate) as { cost: number | null; sales: number | null } | undefined;
    const curCost = cur?.cost ?? null;
    const curSales = cur?.sales ?? null;
    const lyCost = ly?.cost ?? null;
    const lySales = ly?.sales ?? null;
    const isFuture = curDate > today;
    points.push({
      date: curDate,
      curSales: isFuture ? null : curSales,
      curCost: isFuture ? null : curCost,
      curRoas: !isFuture && curCost != null && curCost > 0 && curSales != null ? (curSales / curCost) * 100 : null,
      lyDate,
      lySales,
      lyCost,
      lyRoas: lyCost != null && lyCost > 0 && lySales != null ? (lySales / lyCost) * 100 : null,
    });
  }
  return points;
}
