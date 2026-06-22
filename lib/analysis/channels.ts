import { getDb } from "../db";

export type ChannelMetric = {
  sales: number;       // 売上(円)
  access: number;      // アクセス（広告/アフィリは概算可能、SEOは残差）
  orders: number;
  cvr: number;         // 0-1（access>0時のみ）
  avg_price: number;   // 円
};

export type ChannelKey = "overall" | "ad" | "affiliate" | "seo";

export type ChannelBreakdown = Record<ChannelKey, {
  thisYear: ChannelMetric;
  lastYear: ChannelMetric;
}>;

function blank(): ChannelMetric {
  return { sales: 0, access: 0, orders: 0, cvr: 0, avg_price: 0 };
}

function calcDerived(m: ChannelMetric): ChannelMetric {
  const cvr = m.access > 0 ? m.orders / m.access : 0;
  const avg = m.orders > 0 ? Math.round(m.sales / m.orders) : 0;
  return { ...m, cvr, avg_price: avg };
}

function lastYM(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  return `${y - 1}-${String(m).padStart(2, "0")}`;
}

function periodFromYM(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return {
    start: `${y}-${String(m).padStart(2, "0")}-01`,
    end: `${y}-${String(m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`,
  };
}

/**
 * 商品単位で、当月と昨年同月をチャネル別に分解する。
 *   overall = monthly_product の集計
 *   ad      = rpp_item の集計
 *   affiliate = affiliate_daily の集計（その月の合計）
 *   seo     = overall − ad − affiliate（残差、マイナスは0でクリップ）
 *
 * アクセスは商品全体（monthly_product）のみ確実に取れる。
 * 広告は rpp_item の clicks をアクセスとして近似する。
 * SEOアクセスは全体−広告クリックで近似（純粋なSEOではない）。
 * アフィリのアクセスは取得不可なため0扱い。
 */
export function getProductChannelBreakdown(
  storeId: number,
  productCode: string,
  yearMonth: string,
): ChannelBreakdown {
  const db = getDb();
  const lastYearYM = lastYM(yearMonth);

  // overall: monthly_product
  const overallRows = db
    .prepare(
      `SELECT mp.year_month, mp.sales, mp.access, mp.cvr, mp.orders
       FROM monthly_product mp
       JOIN products p ON p.id = mp.product_id
       WHERE p.store_id = ? AND p.product_code = ? AND mp.year_month IN (?, ?)`,
    )
    .all(storeId, productCode, yearMonth, lastYearYM) as Array<{
    year_month: string;
    sales: number | null;
    access: number | null;
    cvr: number | null;
    orders: number | null;
  }>;
  const overallBy = (ym: string): ChannelMetric => {
    const r = overallRows.find((x) => x.year_month === ym);
    if (!r) return blank();
    const cvr = (r.cvr ?? 0) / 100;
    const sales = r.sales ?? 0;
    const access = r.access ?? 0;
    const orders = r.orders ?? Math.round(access * cvr);
    return calcDerived({ sales, access, orders, cvr: 0, avg_price: 0 });
  };

  // ad: rpp_item (period match by start = first day of ym)
  const { start: curStart } = periodFromYM(yearMonth);
  const { start: prevStart } = periodFromYM(lastYearYM);
  const adRows = db
    .prepare(
      `SELECT period_start, COALESCE(clicks,0) AS clicks,
              COALESCE(sales,0) AS sales,
              COALESCE(orders,0) AS orders
       FROM rpp_item
       WHERE store_id = ? AND product_code = ? AND period_start IN (?, ?)`,
    )
    .all(storeId, productCode, curStart, prevStart) as Array<{
    period_start: string;
    clicks: number;
    sales: number;
    orders: number;
  }>;
  const adBy = (ps: string): ChannelMetric => {
    const r = adRows.find((x) => x.period_start === ps);
    if (!r) return blank();
    return calcDerived({ sales: r.sales, access: r.clicks, orders: r.orders, cvr: 0, avg_price: 0 });
  };

  // affiliate: affiliate_daily summed for the YYYY-MM
  const affRows = db
    .prepare(
      `SELECT substr(date, 1, 7) AS ym,
              COALESCE(SUM(sales),0) AS sales,
              COALESCE(SUM(orders),0) AS orders
       FROM affiliate_daily
       WHERE store_id = ? AND product_code = ? AND substr(date, 1, 7) IN (?, ?)
       GROUP BY substr(date, 1, 7)`,
    )
    .all(storeId, productCode, yearMonth, lastYearYM) as Array<{
    ym: string;
    sales: number;
    orders: number;
  }>;
  const affBy = (ym: string): ChannelMetric => {
    const r = affRows.find((x) => x.ym === ym);
    if (!r) return blank();
    return calcDerived({ sales: r.sales, access: 0, orders: r.orders, cvr: 0, avg_price: 0 });
  };

  // build & compute SEO residual
  const cur = {
    overall: overallBy(yearMonth),
    ad: adBy(curStart),
    affiliate: affBy(yearMonth),
  };
  const last = {
    overall: overallBy(lastYearYM),
    ad: adBy(prevStart),
    affiliate: affBy(lastYearYM),
  };
  const seoOf = (c: typeof cur) => {
    const sales = Math.max(0, c.overall.sales - c.ad.sales - c.affiliate.sales);
    const access = Math.max(0, c.overall.access - c.ad.access); // affiliateのアクセスは不明
    const orders = Math.max(0, c.overall.orders - c.ad.orders - c.affiliate.orders);
    return calcDerived({ sales, access, orders, cvr: 0, avg_price: 0 });
  };

  return {
    overall:  { thisYear: cur.overall,  lastYear: last.overall },
    ad:       { thisYear: cur.ad,       lastYear: last.ad },
    affiliate:{ thisYear: cur.affiliate,lastYear: last.affiliate },
    seo:      { thisYear: seoOf(cur),   lastYear: seoOf(last) },
  };
}

/**
 * アフィリエイト全体（店舗単位）の昨対比較。
 * 期間は YYYY-MM 指定。
 */
export type AffiliateOverallCompare = {
  thisYear: { sales: number; orders: number; uniqueProducts: number };
  lastYear: { sales: number; orders: number; uniqueProducts: number };
  yoy: { sales: number | null; orders: number | null };
};

export function getAffiliateOverallCompare(
  storeId: number,
  yearMonth: string,
  dayCap?: string, // YYYY-MM-DD: 当月をこの日まで、前年も同じMM-DDまでで集計（昨年同時期比較）
): AffiliateOverallCompare {
  const db = getDb();
  const last = lastYM(yearMonth);
  const curCap = dayCap || `${yearMonth}-31`;
  const prevCap = dayCap
    ? `${Number(yearMonth.slice(0, 4)) - 1}${dayCap.slice(4)}`
    : `${last}-31`;
  const sums = db
    .prepare(
      `SELECT substr(date,1,7) AS ym,
              COALESCE(SUM(sales),0)  AS sales,
              COALESCE(SUM(orders),0) AS orders,
              COUNT(DISTINCT product_code) AS uniqueProducts
       FROM affiliate_daily
       WHERE store_id = ? AND (
              (substr(date,1,7) = ? AND date <= ?) OR
              (substr(date,1,7) = ? AND date <= ?))
       GROUP BY substr(date,1,7)`,
    )
    .all(storeId, yearMonth, curCap, last, prevCap) as Array<{
    ym: string;
    sales: number;
    orders: number;
    uniqueProducts: number;
  }>;
  const by = (ym: string) =>
    sums.find((r) => r.ym === ym) ?? { sales: 0, orders: 0, uniqueProducts: 0 };
  const ty = by(yearMonth);
  const ly = by(last);
  const ratio = (a: number, b: number) => (b === 0 ? null : (a - b) / b);
  return {
    thisYear: { sales: ty.sales, orders: ty.orders, uniqueProducts: ty.uniqueProducts },
    lastYear: { sales: ly.sales, orders: ly.orders, uniqueProducts: ly.uniqueProducts },
    yoy: { sales: ratio(ty.sales, ly.sales), orders: ratio(ty.orders, ly.orders) },
  };
}

/**
 * アフィリエイト商品別の昨対比較（その月）
 */
export type AffiliateProductCompare = {
  product_code: string;
  name: string | null;
  thisYearSales: number;
  thisYearOrders: number;
  lastYearSales: number;
  lastYearOrders: number;
  yoySales: number | null;
  maxDailySales: number;
  spikeDate: string | null;
};

export function getAffiliateProductCompares(
  storeId: number,
  yearMonth: string,
): AffiliateProductCompare[] {
  const db = getDb();
  const last = lastYM(yearMonth);
  const rows = db
    .prepare(
      `SELECT a.product_code,
              p.name,
              substr(a.date,1,7) AS ym,
              COALESCE(SUM(a.sales),0)  AS sales,
              COALESCE(SUM(a.orders),0) AS orders,
              MAX(a.sales) AS maxDaily,
              (SELECT date FROM affiliate_daily a2
               WHERE a2.store_id = a.store_id
                 AND a2.product_code = a.product_code
                 AND substr(a2.date,1,7) = substr(a.date,1,7)
               ORDER BY a2.sales DESC LIMIT 1) AS spikeDate
       FROM affiliate_daily a
       LEFT JOIN products p ON p.id = a.product_id
       WHERE a.store_id = ? AND substr(a.date,1,7) IN (?, ?)
       GROUP BY a.product_code, substr(a.date,1,7)`,
    )
    .all(storeId, yearMonth, last) as Array<{
    product_code: string;
    name: string | null;
    ym: string;
    sales: number;
    orders: number;
    maxDaily: number;
    spikeDate: string | null;
  }>;

  const byCode = new Map<string, AffiliateProductCompare>();
  for (const r of rows) {
    const existing =
      byCode.get(r.product_code) ?? {
        product_code: r.product_code,
        name: r.name,
        thisYearSales: 0,
        thisYearOrders: 0,
        lastYearSales: 0,
        lastYearOrders: 0,
        yoySales: null,
        maxDailySales: 0,
        spikeDate: null,
      };
    if (r.ym === yearMonth) {
      existing.thisYearSales = r.sales;
      existing.thisYearOrders = r.orders;
      existing.maxDailySales = r.maxDaily;
      existing.spikeDate = r.spikeDate;
    } else if (r.ym === last) {
      existing.lastYearSales = r.sales;
      existing.lastYearOrders = r.orders;
    }
    if (!existing.name && r.name) existing.name = r.name;
    byCode.set(r.product_code, existing);
  }
  const result = Array.from(byCode.values());
  for (const r of result) {
    r.yoySales = r.lastYearSales === 0 ? null : (r.thisYearSales - r.lastYearSales) / r.lastYearSales;
  }
  result.sort((a, b) => b.thisYearSales - a.thisYearSales);
  return result;
}

/**
 * メルマガ（rmail_daily）の月次集計と昨対比較。
 * rmail_daily は月次データを「月初の日付」で格納している前提。
 */
export type RmailMetrics = {
  sales: number;
  clicks: number;
  orders: number;
  send_count: number;
  sent: number;
  opened: number;
  open_rate: number;
  conv_rate: number;
  sales_per_send: number;
};

export type RmailMonthlyCompare = {
  thisYear: RmailMetrics;
  lastYear: RmailMetrics;
  yoy: {
    sales: number | null;
    clicks: number | null;
    orders: number | null;
    sent: number | null;
    opened: number | null;
    open_rate: number | null;
    conv_rate: number | null;
    sales_per_send: number | null;
    send_count: number | null;
  };
  monthlySeries: Array<{ ym: string; sales: number; clicks: number; orders: number; sent: number }>;
};

const emptyRmail: RmailMetrics = {
  sales: 0, clicks: 0, orders: 0, send_count: 0, sent: 0, opened: 0,
  open_rate: 0, conv_rate: 0, sales_per_send: 0,
};

export function getRmailMonthlyCompare(
  storeId: number,
  yearMonth: string,
): RmailMonthlyCompare {
  const db = getDb();
  const last = lastYM(yearMonth);
  const series = db
    .prepare(
      `SELECT substr(date,1,7) AS ym,
              COALESCE(sales,0)         AS sales,
              COALESCE(clicks,0)        AS clicks,
              COALESCE(orders,0)        AS orders,
              COALESCE(send_count,0)    AS send_count,
              COALESCE(sent,0)          AS sent,
              COALESCE(opened,0)        AS opened,
              COALESCE(open_rate,0)     AS open_rate,
              COALESCE(conv_rate,0)     AS conv_rate,
              COALESCE(sales_per_send,0) AS sales_per_send
       FROM rmail_daily
       WHERE store_id = ?
       ORDER BY ym DESC
       LIMIT 24`,
    )
    .all(storeId) as Array<RmailMetrics & { ym: string }>;
  const by = (ym: string): RmailMetrics => {
    const row = series.find((r) => r.ym === ym);
    if (!row) return emptyRmail;
    const { ym: _ym, ...rest } = row;
    return rest;
  };
  const ty = by(yearMonth);
  const ly = by(last);
  const ratio = (a: number, b: number) => (b === 0 ? null : (a - b) / b);
  return {
    thisYear: ty,
    lastYear: ly,
    yoy: {
      sales: ratio(ty.sales, ly.sales),
      clicks: ratio(ty.clicks, ly.clicks),
      orders: ratio(ty.orders, ly.orders),
      sent: ratio(ty.sent, ly.sent),
      opened: ratio(ty.opened, ly.opened),
      open_rate: ratio(ty.open_rate, ly.open_rate),
      conv_rate: ratio(ty.conv_rate, ly.conv_rate),
      sales_per_send: ratio(ty.sales_per_send, ly.sales_per_send),
      send_count: ratio(ty.send_count, ly.send_count),
    },
    monthlySeries: series.slice().sort((a, b) => a.ym.localeCompare(b.ym)).map((r) => ({
      ym: r.ym, sales: r.sales, clicks: r.clicks, orders: r.orders, sent: r.sent,
    })),
  };
}
