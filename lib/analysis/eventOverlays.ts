import { getDb } from "../db";

/**
 * 期間内に重なる楽天イベントを取得。トレンドチャート上に帯表示するため。
 */
export type EventOverlay = {
  start: string;          // YYYY-MM-DD
  end: string;
  title: string;
  category: string | null;
  short: string;          // チャート上の短縮ラベル
  color: string;          // CSS変数
};

const COLOR_BY_CATEGORY: Record<string, string> = {
  marathon: "var(--blue)",
  super_sale: "var(--red)",
  point_day: "var(--gold)",
  wonderful_day: "var(--purple)",
  loyalty: "var(--orange)",
};

function shorten(title: string): string {
  if (title.includes("マラソン")) return "マラソン";
  if (title.includes("スーパーSALE") || title.includes("スーパーセール")) return "スーパーSALE";
  if (title.includes("5と0")) return "5と0の日";
  if (title.includes("ワンダフル")) return "ワンダフルデー";
  if (title.includes("ご愛顧感謝")) return "ご愛顧感謝デー";
  if (title.includes("カードの日")) return "カードの日";
  if (title.includes("お買い物")) return "お買い物マラソン";
  return title.slice(0, 12);
}

export function getEventOverlays(periodStart: string, periodEnd: string): EventOverlay[] {
  const db = getDb();
  // start_at / end_at は "YYYY-MM-DD HH:MM" 形式の場合あり
  const rows = db
    .prepare(
      `SELECT event_name, start_at, end_at, category
       FROM rakuten_events
       WHERE substr(start_at, 1, 10) <= ? AND substr(end_at, 1, 10) >= ?
       ORDER BY start_at`,
    )
    .all(periodEnd, periodStart) as Array<{
    event_name: string;
    start_at: string;
    end_at: string;
    category: string | null;
  }>;

  // 同種イベントの重複（5と0の日が複数）はマージせず、複数日にまたがるイベント（マラソン等）を優先
  const filtered = rows
    .map((r) => ({
      title: r.event_name,
      start: r.start_at.slice(0, 10),
      end: r.end_at.slice(0, 10),
      category: r.category,
      short: shorten(r.event_name),
      color: COLOR_BY_CATEGORY[r.category ?? ""] || "var(--ink-faint)",
    }))
    // 期間内に切り出し
    .map((e) => ({
      ...e,
      start: e.start < periodStart ? periodStart : e.start,
      end: e.end > periodEnd ? periodEnd : e.end,
    }))
    // 単日イベント（5と0の日、ワンダフル等）は省略してマラソン・スーパーSALEのみ強調
    .filter((e) => e.category === "marathon" || e.category === "super_sale");
  return filtered;
}
