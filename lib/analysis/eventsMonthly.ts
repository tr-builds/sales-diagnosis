import {
  getEventsForMonth,
  getEventMetrics,
  type RakutenEvent,
  type EventMetrics,
} from "./events";

/**
 * イベント比較ページ用：当月の楽天イベント（マラソン・スーパーSALE）を
 * 合算した実績を、今年 vs 昨年同月で返す。
 * 既存の events.ts は編集せず、ここに月次合算ロジックをまとめる。
 */

export type EventAggregate = {
  sales: number;
  access: number;
  orders: number;
  cvr: number;
  avg_price: number;
  days: number;
  events: { ev: RakutenEvent; m: EventMetrics }[];
};

const CATEGORIES = ["marathon", "super_sale"];

function aggregate(storeId: number, events: RakutenEvent[]): EventAggregate {
  // 同一期間の重複（前半/後半マラソンの取りこぼし等）を排除
  const seen = new Set<string>();
  const uniq: RakutenEvent[] = [];
  for (const e of events) {
    const key = `${e.category}__${e.start_at.slice(0, 10)}__${e.end_at.slice(0, 10)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    uniq.push(e);
  }

  let sales = 0;
  let access = 0;
  let orders = 0;
  let days = 0;
  const list = uniq.map((ev) => {
    const m = getEventMetrics(storeId, ev);
    sales += m.sales;
    access += m.access;
    orders += m.orders;
    days += m.days;
    return { ev, m };
  });

  const cvr = access > 0 ? orders / access : 0;
  const avg_price = orders > 0 ? Math.round(sales / orders) : 0;
  return { sales, access, orders, cvr, avg_price, days, events: list };
}

export type MonthEventComparison = {
  ym: string;
  lastYM: string;
  thisYear: EventAggregate;
  lastYear: EventAggregate;
};

export function getMonthEventComparison(storeId: number, yearMonth: string): MonthEventComparison {
  const [y, m] = yearMonth.split("-").map(Number);
  const lastYM = `${y - 1}-${String(m).padStart(2, "0")}`;
  return {
    ym: yearMonth,
    lastYM,
    thisYear: aggregate(storeId, getEventsForMonth(yearMonth, CATEGORIES)),
    lastYear: aggregate(storeId, getEventsForMonth(lastYM, CATEGORIES)),
  };
}

/** EventAggregate を buildEventCompareReport に渡すための擬似イベント＋メトリクス。 */
export function aggregateAsEvent(agg: EventAggregate, yearMonth: string, label: string): {
  ev: RakutenEvent;
  m: EventMetrics;
} {
  const [y, m] = yearMonth.split("-").map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return {
    ev: {
      id: 0,
      event_name: label,
      start_at: `${yearMonth}-01`,
      end_at: `${yearMonth}-${String(lastDay).padStart(2, "0")}`,
      category: "marathon",
    },
    m: {
      sales: agg.sales,
      access: agg.access,
      orders: agg.orders,
      cvr: agg.cvr,
      avg_price: agg.avg_price,
      days: agg.days,
    },
  };
}
