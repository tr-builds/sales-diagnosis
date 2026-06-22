import { getDb } from "../db";

export type OverallMetrics = {
  sales: number;
  access: number;
  cvr: number;        // 0-1
  avg_price: number;
  orders: number;
};

export type OverallComparison = {
  thisYear: OverallMetrics;
  lastYear: OverallMetrics;
  period: { start: string; end: string };
  yoy: {
    sales: number | null;
    access: number | null;
    cvr: number | null;
    avg_price: number | null;
    orders: number | null;
  };
  contribution: {
    accessEffect: number;
    cvrEffect: number;
    priceEffect: number;
  };
};

function ratio(a: number | null, b: number | null): number | null {
  if (a == null || b == null || b === 0) return null;
  return (a - b) / b;
}

function aggregate(storeId: number, start: string, end: string): OverallMetrics {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT
         COALESCE(SUM(sales), 0)   AS sales,
         COALESCE(SUM(access), 0)  AS access,
         COALESCE(AVG(cvr), 0)     AS cvr,
         COALESCE(AVG(avg_price), 0) AS avg_price
       FROM daily_overall
       WHERE store_id = ? AND date BETWEEN ? AND ?`,
    )
    .get(storeId, start, end) as {
    sales: number;
    access: number;
    cvr: number;
    avg_price: number;
  };
  const cvrPct = row.cvr / 100;
  const orders = row.access > 0 && cvrPct > 0 ? Math.round(row.access * cvrPct) : 0;
  return {
    sales: row.sales,
    access: row.access,
    cvr: cvrPct,
    avg_price: Math.round(row.avg_price),
    orders,
  };
}

function shiftYear(date: string, years: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return `${y + years}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function getOverallComparison(
  storeId: number,
  start: string,
  end: string,
): OverallComparison {
  const thisYear = aggregate(storeId, start, end);
  const lastYear = aggregate(storeId, shiftYear(start, -1), shiftYear(end, -1));
  const accessEffect = (thisYear.access - lastYear.access) * lastYear.cvr * lastYear.avg_price;
  const cvrEffect = thisYear.access * (thisYear.cvr - lastYear.cvr) * lastYear.avg_price;
  const priceEffect = thisYear.access * thisYear.cvr * (thisYear.avg_price - lastYear.avg_price);
  return {
    thisYear,
    lastYear,
    period: { start, end },
    yoy: {
      sales: ratio(thisYear.sales, lastYear.sales),
      access: ratio(thisYear.access, lastYear.access),
      cvr: ratio(thisYear.cvr, lastYear.cvr),
      avg_price: ratio(thisYear.avg_price, lastYear.avg_price),
      orders: ratio(thisYear.orders, lastYear.orders),
    },
    contribution: {
      accessEffect: Math.round(accessEffect),
      cvrEffect: Math.round(cvrEffect),
      priceEffect: Math.round(priceEffect),
    },
  };
}

export type ProductContribution = {
  product_id: number;
  product_code: string;
  name: string;
  thisYearSales: number;
  lastYearSales: number;
  delta: number;
};

export type ContributionAnalysis = {
  totalDelta: number;
  totalDeclineDelta: number;
  decliningProducts: ProductContribution[];
  topN: number;
  topNContribution: number;
  declineRatio: number;
  judgment: "individual" | "trend" | "mixed";
};

export function getContributionAnalysis(
  storeId: number,
  yearMonth: string,
  topN: number = 10,
): ContributionAnalysis {
  const db = getDb();
  const [y, m] = yearMonth.split("-").map(Number);
  const lastYM = `${y - 1}-${String(m).padStart(2, "0")}`;

  const rows = db
    .prepare(
      `SELECT
         p.id AS product_id,
         p.product_code,
         p.name,
         COALESCE(cur.sales, 0)  AS thisYearSales,
         COALESCE(prev.sales, 0) AS lastYearSales
       FROM products p
       LEFT JOIN monthly_product cur
         ON cur.product_id = p.id AND cur.year_month = ?
       LEFT JOIN monthly_product prev
         ON prev.product_id = p.id AND prev.year_month = ?
       WHERE p.store_id = ?
         AND (cur.sales IS NOT NULL OR prev.sales IS NOT NULL)`,
    )
    .all(yearMonth, lastYM, storeId) as Array<{
    product_id: number;
    product_code: string;
    name: string;
    thisYearSales: number;
    lastYearSales: number;
  }>;

  const products: ProductContribution[] = rows.map((r) => ({
    ...r,
    delta: r.thisYearSales - r.lastYearSales,
  }));

  const totalDelta = products.reduce((s, p) => s + p.delta, 0);
  const declining = products.filter((p) => p.delta < 0).sort((a, b) => a.delta - b.delta);
  const totalDeclineDelta = declining.reduce((s, p) => s + p.delta, 0);
  const topNDelta = declining.slice(0, topN).reduce((s, p) => s + p.delta, 0);
  const topNContribution = totalDeclineDelta === 0 ? 0 : topNDelta / totalDeclineDelta;
  const declineRatio = products.length === 0 ? 0 : declining.length / products.length;

  let judgment: ContributionAnalysis["judgment"] = "mixed";
  if (topNContribution >= 0.7) judgment = "individual";
  else if (topNContribution <= 0.4) judgment = "trend";

  return {
    totalDelta,
    totalDeclineDelta,
    decliningProducts: declining,
    topN,
    topNContribution,
    declineRatio,
    judgment,
  };
}

/** 日次の今期 vs 昨期の比較データ（同月日でマッチング） */
export type DailyComparisonRow = {
  date: string;            // 今期側の日付
  weekday: string;
  thisYear: {
    sales: number | null;
    access: number | null;
    cvr: number | null;        // 0-1
    avg_price: number | null;
  };
  lastYear: {
    sales: number | null;
    access: number | null;
    cvr: number | null;
    avg_price: number | null;
  };
  yoy: {
    sales: number | null;
    access: number | null;
    cvr: number | null;
    avg_price: number | null;
  };
};

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

function pctRatio(a: number | null, b: number | null) {
  if (a == null || b == null || b === 0) return null;
  return (a - b) / b;
}

export function getDailyComparison(
  storeId: number,
  start: string,
  end: string,
): DailyComparisonRow[] {
  const db = getDb();
  const cur = db
    .prepare(
      `SELECT date, sales, access, cvr, avg_price FROM daily_overall WHERE store_id = ? AND date BETWEEN ? AND ? ORDER BY date`,
    )
    .all(storeId, start, end) as Array<{
    date: string;
    sales: number | null;
    access: number | null;
    cvr: number | null;
    avg_price: number | null;
  }>;
  const prev = db
    .prepare(
      `SELECT date, sales, access, cvr, avg_price FROM daily_overall WHERE store_id = ? AND date BETWEEN ? AND ?`,
    )
    .all(storeId, shiftYear(start, -1), shiftYear(end, -1)) as Array<{
    date: string;
    sales: number | null;
    access: number | null;
    cvr: number | null;
    avg_price: number | null;
  }>;
  const prevMap = new Map<string, (typeof prev)[number]>();
  for (const p of prev) prevMap.set(p.date.slice(5), p);

  // 今期の全日付（month単位で1〜末日）を生成し、未到達日も含める
  const [sy, sm, sd] = start.split("-").map(Number);
  const [ey, em, ed] = end.split("-").map(Number);
  const allDates: string[] = [];
  const cursor = new Date(sy, sm - 1, sd);
  const endD = new Date(ey, em - 1, ed);
  while (cursor <= endD) {
    const ym = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`;
    allDates.push(ym);
    cursor.setDate(cursor.getDate() + 1);
  }
  const curMap = new Map(cur.map((c) => [c.date, c]));

  return allDates.map((d) => {
    const c = curMap.get(d);
    const p = prevMap.get(d.slice(5));
    const day = new Date(d + "T00:00:00").getDay();
    const tyCvr = c?.cvr != null ? c.cvr / 100 : null;
    const lyCvr = p?.cvr != null ? p.cvr / 100 : null;
    return {
      date: d,
      weekday: WEEKDAYS[day],
      thisYear: {
        sales: c?.sales ?? null,
        access: c?.access ?? null,
        cvr: tyCvr,
        avg_price: c?.avg_price ?? null,
      },
      lastYear: {
        sales: p?.sales ?? null,
        access: p?.access ?? null,
        cvr: lyCvr,
        avg_price: p?.avg_price ?? null,
      },
      yoy: {
        sales: pctRatio(c?.sales ?? null, p?.sales ?? null),
        access: pctRatio(c?.access ?? null, p?.access ?? null),
        cvr: pctRatio(tyCvr, lyCvr),
        avg_price: pctRatio(c?.avg_price ?? null, p?.avg_price ?? null),
      },
    };
  });
}
