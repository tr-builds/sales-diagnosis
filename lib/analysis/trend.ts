import { getDb } from "../db";

export type DailyPoint = {
  date: string;      // YYYY-MM-DD（今期の日付）
  thisYear: number | null;
  lastYear: number | null;
};

export type InventorySignal = {
  date: string;
  reason: string;
};

export type TrendData = {
  metric: "sales" | "access" | "cvr" | "avg_price";
  points: DailyPoint[];
  inventorySignals: InventorySignal[];
};

function shiftYear(date: string, years: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return `${y + years}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function ymKey(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return `${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function getDailyTrend(
  storeId: number,
  start: string,
  end: string,
  metric: TrendData["metric"] = "sales",
): TrendData {
  const db = getDb();
  const col = {
    sales: "sales",
    access: "access",
    cvr: "cvr",
    avg_price: "avg_price",
  }[metric];

  const cur = db
    .prepare(
      `SELECT date, ${col} AS v, sales, access, cvr FROM daily_overall WHERE store_id = ? AND date BETWEEN ? AND ? ORDER BY date`,
    )
    .all(storeId, start, end) as Array<{
    date: string;
    v: number | null;
    sales: number | null;
    access: number | null;
    cvr: number | null;
  }>;

  const prev = db
    .prepare(
      `SELECT date, ${col} AS v FROM daily_overall WHERE store_id = ? AND date BETWEEN ? AND ? ORDER BY date`,
    )
    .all(storeId, shiftYear(start, -1), shiftYear(end, -1)) as Array<{ date: string; v: number | null }>;

  // 昨期データを「月日」でインデックス化
  const prevMap = new Map<string, number | null>();
  for (const p of prev) prevMap.set(ymKey(p.date), p.v);

  const points: DailyPoint[] = cur.map((c) => ({
    date: c.date,
    thisYear: c.v,
    lastYear: prevMap.get(ymKey(c.date)) ?? null,
  }));

  // 在庫起因シグナル簡易判定：
  // - 売上が前7日平均の20%以下 かつ アクセスも前7日平均の30%以下
  // - もしくは売上0かつアクセス0
  const inventorySignals: InventorySignal[] = [];
  for (let i = 0; i < cur.length; i++) {
    const today = cur[i];
    if (today.sales == null) continue;
    if (today.sales === 0 && (today.access ?? 0) === 0) {
      inventorySignals.push({ date: today.date, reason: "売上・アクセスともに0（在庫切れor販売停止の可能性）" });
      continue;
    }
    const window = cur.slice(Math.max(0, i - 7), i).filter((x) => x.sales != null);
    if (window.length < 3) continue;
    const avgSales = window.reduce((s, x) => s + (x.sales ?? 0), 0) / window.length;
    const avgAccess = window.reduce((s, x) => s + (x.access ?? 0), 0) / window.length;
    if (
      avgSales > 0 &&
      avgAccess > 0 &&
      (today.sales ?? 0) <= avgSales * 0.2 &&
      (today.access ?? 0) <= avgAccess * 0.3
    ) {
      inventorySignals.push({
        date: today.date,
        reason: `売上・アクセスが直近7日平均から急減（在庫切れ起因の可能性）`,
      });
    }
  }

  return { metric, points, inventorySignals };
}

/**
 * チャネル別の売上構成（広告/その他流入）。
 * MVPでは rpp_daily が未取得の店舗が多いので、データがあれば広告分を表示。
 */
export type ChannelDailyPoint = {
  date: string;
  total: number;
  ad: number;
  other: number;
};

/**
 * チャネル別の月間サマリー（全体 / その他 / 広告合算 / アフィリ）
 * - 広告合算 = rpp_daily + other_ads_daily(TDA, CPA等)
 * - アフィリ = affiliate_daily
 * - その他   = 全体 − 広告 − アフィリ（SEO・CRM等）
 * 当期・昨年期間の両方を返し、昨対計算は呼び出し側で実施。
 */
export type ChannelSummary = {
  key: "overall" | "other" | "ad" | "affiliate";
  label: string;
  description: string;
  sales: number;
  access: number | null;       // アクセス取得不可なら null
  cvr: number | null;          // 0-1
  avg_price: number | null;
};

function shiftPeriod(start: string, end: string, years: number) {
  const sp = start.split("-").map(Number);
  const ep = end.split("-").map(Number);
  return {
    start: `${sp[0] + years}-${String(sp[1]).padStart(2, "0")}-${String(sp[2]).padStart(2, "0")}`,
    end: `${ep[0] + years}-${String(ep[1]).padStart(2, "0")}-${String(ep[2]).padStart(2, "0")}`,
  };
}

function aggregateChannels(
  storeId: number,
  start: string,
  end: string,
): ChannelSummary[] {
  const db = getDb();
  // 全体
  const ov = db
    .prepare(
      `SELECT COALESCE(SUM(sales),0) AS sales,
              COALESCE(SUM(access),0) AS access,
              COALESCE(AVG(cvr),0) AS cvr
       FROM daily_overall WHERE store_id = ? AND date BETWEEN ? AND ?`,
    )
    .get(storeId, start, end) as { sales: number; access: number; cvr: number };
  const overallCvr = ov.cvr / 100;
  const overallOrders = ov.access > 0 ? Math.round(ov.access * overallCvr) : 0;
  const overall: ChannelSummary = {
    key: "overall",
    label: "全体",
    description: "店舗全体の合計",
    sales: ov.sales,
    access: ov.access,
    cvr: overallCvr,
    avg_price: overallOrders > 0 ? Math.round(ov.sales / overallOrders) : 0,
  };

  // 広告（RPP日次 + その他広告日次）
  const rppAd = db
    .prepare(
      `SELECT COALESCE(SUM(clicks),0) AS clicks,
              COALESCE(SUM(cost),0) AS cost,
              COALESCE(SUM(sales),0) AS sales,
              COALESCE(SUM(orders),0) AS orders
       FROM rpp_daily WHERE store_id = ? AND date BETWEEN ? AND ?`,
    )
    .get(storeId, start, end) as { clicks: number; cost: number; sales: number; orders: number };
  const otherAd = db
    .prepare(
      `SELECT COALESCE(SUM(clicks),0) AS clicks,
              COALESCE(SUM(cost),0) AS cost,
              COALESCE(SUM(sales),0) AS sales
       FROM other_ads_daily WHERE store_id = ? AND date BETWEEN ? AND ?`,
    )
    .get(storeId, start, end) as { clicks: number; cost: number; sales: number };
  const adSales = rppAd.sales + otherAd.sales;
  const adAccess = rppAd.clicks + otherAd.clicks;
  const adOrders = rppAd.orders;
  const adCvr = adAccess > 0 ? adOrders / adAccess : 0;
  const ad: ChannelSummary = {
    key: "ad",
    label: "広告（RPP+TDA+CPA）",
    description: "RPP / TDA / CPA の合算",
    sales: adSales,
    access: adAccess > 0 ? adAccess : null,
    cvr: adAccess > 0 ? adCvr : null,
    avg_price: adOrders > 0 ? Math.round(adSales / adOrders) : null,
  };

  // アフィリ
  const aff = db
    .prepare(
      `SELECT COALESCE(SUM(sales),0) AS sales,
              COALESCE(SUM(orders),0) AS orders
       FROM affiliate_daily WHERE store_id = ? AND date BETWEEN ? AND ?`,
    )
    .get(storeId, start, end) as { sales: number; orders: number };
  const affiliate: ChannelSummary = {
    key: "affiliate",
    label: "アフィリエイト",
    description: "楽天アフィリエイト経由",
    sales: aff.sales,
    access: null,
    cvr: null,
    avg_price: aff.orders > 0 ? Math.round(aff.sales / aff.orders) : null,
  };

  // その他（残差）
  // 注：残差ロジックの宿命として、広告/アフィリの orders が大きい月は
  // 残差 orders がほぼゼロに圧縮され、客単価・CVR がノイズに近い極端値になる。
  // また広告 orders は rpp_daily のみ（TDA/CPA の orders はDBに無い）ため、
  // 広告 orders が過少評価され、その分残差 orders が過大評価される歪みもある。
  // そこで「残差 orders が少なすぎる」場合は CVR / 客単価を null にして
  // UI 上は「— データ不足」と表示し、誤解を招く数値を出さないようにする。
  const otherSales = Math.max(0, ov.sales - adSales - aff.sales);
  const otherAccess = ov.access != null ? Math.max(0, ov.access - adAccess) : null;
  const otherOrders = Math.max(0, overallOrders - adOrders - aff.orders);
  // 閾値：残差売上が全体の 5% 未満、残差 orders が 30件未満、
  // または残差 orders が全体 orders の 5% 未満ならノイズと判断して非表示。
  // 今回のケース：残差売上 49,161 / 全体 4,827,460 = 1% → ノイズ扱いになる
  const otherSalesShare = ov.sales > 0 ? otherSales / ov.sales : 0;
  const isResidualTooSmall =
    otherSalesShare < 0.05 ||
    otherOrders < 30 ||
    (overallOrders > 0 && otherOrders / overallOrders < 0.05);
  const otherCvr = isResidualTooSmall
    ? null
    : otherAccess && otherAccess > 0 ? otherOrders / otherAccess : null;
  const otherAvgPrice = isResidualTooSmall
    ? null
    : otherOrders > 0 ? Math.round(otherSales / otherOrders) : null;
  const other: ChannelSummary = {
    key: "other",
    label: "その他（SEO・CRM 含む）",
    description: "全体 − 広告 − アフィリ の残差",
    sales: otherSales,
    access: otherAccess,
    cvr: otherCvr,
    avg_price: otherAvgPrice,
  };

  return [overall, other, ad, affiliate];
}

export type ChannelCompare = {
  channel: ChannelSummary;
  lastYear: ChannelSummary;
  yoy: {
    sales: number | null;
    access: number | null;
    cvr: number | null;
    avg_price: number | null;
  };
};

function ratio(a: number | null | undefined, b: number | null | undefined): number | null {
  if (a == null || b == null || b === 0) return null;
  return (a - b) / b;
}

export function getChannelComparisons(
  storeId: number,
  start: string,
  end: string,
): ChannelCompare[] {
  const cur = aggregateChannels(storeId, start, end);
  const prevPeriod = shiftPeriod(start, end, -1);
  const prev = aggregateChannels(storeId, prevPeriod.start, prevPeriod.end);
  return cur.map((c, i) => {
    const p = prev[i];
    return {
      channel: c,
      lastYear: p,
      yoy: {
        sales: ratio(c.sales, p.sales),
        access: ratio(c.access, p.access),
        cvr: ratio(c.cvr, p.cvr),
        avg_price: ratio(c.avg_price, p.avg_price),
      },
    };
  });
}

export function getChannelTrend(storeId: number, start: string, end: string): ChannelDailyPoint[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT d.date,
              COALESCE(d.sales, 0) AS total,
              COALESCE(r.sales, 0) AS ad
       FROM daily_overall d
       LEFT JOIN rpp_daily r ON r.store_id = d.store_id AND r.date = d.date
       WHERE d.store_id = ? AND d.date BETWEEN ? AND ?
       ORDER BY d.date`,
    )
    .all(storeId, start, end) as Array<{ date: string; total: number; ad: number }>;
  return rows.map((r) => ({
    date: r.date,
    total: r.total,
    ad: r.ad,
    other: Math.max(0, r.total - r.ad),
  }));
}
