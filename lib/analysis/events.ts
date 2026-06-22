import { getDb } from "../db";

export type RakutenEvent = {
  id: number;
  event_name: string;
  start_at: string;   // "YYYY-MM-DD HH:MM" or "YYYY-MM-DD"
  end_at: string;
  category: string | null;
};

export function getAllEvents(): RakutenEvent[] {
  return getDb()
    .prepare(`SELECT id, event_name, start_at, end_at, category FROM rakuten_events ORDER BY start_at DESC`)
    .all() as RakutenEvent[];
}

export function getEventById(id: number): RakutenEvent | null {
  return getDb()
    .prepare(`SELECT id, event_name, start_at, end_at, category FROM rakuten_events WHERE id = ?`)
    .get(id) as RakutenEvent | null;
}

function dateOnly(s: string): string {
  return s.slice(0, 10);
}

export type EventMetrics = {
  sales: number;
  access: number;
  orders: number;
  cvr: number;
  avg_price: number;
  days: number;
};

/**
 * 対象月（YYYY-MM）に絡むイベントを抽出する。
 * 期間が当月に少しでも重なるものを返す。
 * categories を指定すると、そのカテゴリのみフィルタする（マラソン・スーパーセール等）。
 */
export function getEventsForMonth(yearMonth: string, categories?: string[]): RakutenEvent[] {
  const all = getAllEvents();
  const [y, m] = yearMonth.split("-").map(Number);
  const monthStart = new Date(y, m - 1, 1).getTime();
  const monthEnd = new Date(y, m, 0, 23, 59, 59).getTime();
  let filtered = all.filter((e) => {
    const s = new Date(e.start_at.replace(" ", "T")).getTime();
    const en = new Date(e.end_at.replace(" ", "T")).getTime();
    return s <= monthEnd && en >= monthStart;
  });
  if (categories && categories.length > 0) {
    filtered = filtered.filter((e) => e.category != null && categories.includes(e.category));
  }
  return filtered;
}

/**
 * 同名（or 同カテゴリ）で「前年」のイベントを探す。
 * "お買い物マラソン 2026/05 前半" → "お買い物マラソン 2025/05 前半"
 */
export function findSameEventLastYear(ev: RakutenEvent): RakutenEvent | null {
  const all = getAllEvents();
  // 年だけ違うラベルを優先
  const m = ev.event_name.match(/(\d{4})/);
  if (!m) return null;
  const y = Number(m[1]);
  const lastYearName = ev.event_name.replace(String(y), String(y - 1));
  return all.find((e) => e.event_name === lastYearName) ?? null;
}

// buildEventCompareSummary は client component からも使うため eventCommentary.ts に切り出した。
// 後方互換のため re-export する。
export { buildEventCompareSummary } from "./eventCommentary";

export function getEventMetrics(storeId: number, ev: RakutenEvent): EventMetrics {
  const db = getDb();
  const start = dateOnly(ev.start_at);
  const end = dateOnly(ev.end_at);
  const row = db
    .prepare(
      `SELECT COALESCE(SUM(sales),0)  AS sales,
              COALESCE(SUM(access),0) AS access,
              COALESCE(AVG(cvr),0)    AS cvr,
              COALESCE(AVG(avg_price),0) AS avg_price,
              COUNT(*) AS days
       FROM daily_overall
       WHERE store_id = ? AND date BETWEEN ? AND ?`,
    )
    .get(storeId, start, end) as {
    sales: number;
    access: number;
    cvr: number;
    avg_price: number;
    days: number;
  };
  const cvr = row.cvr / 100;
  const orders = row.access > 0 ? Math.round(row.access * cvr) : 0;
  const avg_price = orders > 0 ? Math.round(row.sales / orders) : Math.round(row.avg_price);
  return {
    sales: row.sales,
    access: row.access,
    cvr,
    orders,
    avg_price,
    days: row.days,
  };
}
