import { getDb } from "../db";

export type PromotionItem = {
  kind: "event" | "coupon";
  id: number;
  name: string;
  start: string;       // YYYY-MM-DD HH:mm or YYYY-MM-DD
  end: string;
  category?: string | null;
  discountText?: string;
  acquired?: number | null;
  used?: number | null;
};

/** 指定月（YYYY-MM）に重なる楽天イベント＋クーポンを取得（start_at 昇順） */
export function getPromotionsForMonth(storeId: number, yearMonth: string): {
  events: PromotionItem[];
  coupons: PromotionItem[];
  daysInMonth: number;
} {
  const [y, m] = yearMonth.split("-").map(Number);
  const monthStart = `${yearMonth}-01`;
  const daysInMonth = new Date(y, m, 0).getDate();
  const monthEnd = `${yearMonth}-${String(daysInMonth).padStart(2, "0")} 23:59`;
  const db = getDb();

  const evRows = db
    .prepare(
      `SELECT id, event_name, start_at, end_at, category
       FROM rakuten_events
       WHERE start_at <= ? AND end_at >= ?
       ORDER BY start_at ASC`,
    )
    .all(monthEnd, monthStart) as Array<{
      id: number; event_name: string; start_at: string; end_at: string; category: string | null;
    }>;

  const cpRows = db
    .prepare(
      `SELECT id, coupon_name, discount_type, discount_value, start_at, end_at, acquired_count, used_count
       FROM coupons
       WHERE store_id = ? AND start_at <= ? AND end_at >= ?
       ORDER BY start_at ASC`,
    )
    .all(storeId, monthEnd, monthStart) as Array<{
      id: number; coupon_name: string | null; discount_type: string | null; discount_value: number | null;
      start_at: string; end_at: string; acquired_count: number | null; used_count: number | null;
    }>;

  const events: PromotionItem[] = evRows.map((r) => ({
    kind: "event", id: r.id, name: r.event_name, start: r.start_at, end: r.end_at, category: r.category,
  }));
  const coupons: PromotionItem[] = cpRows.map((r) => ({
    kind: "coupon", id: r.id, name: r.coupon_name ?? "(無名クーポン)", start: r.start_at, end: r.end_at,
    discountText: r.discount_value != null
      ? `${r.discount_value}${r.discount_type === "率" ? "%" : r.discount_type === "額" ? "円" : ""}`
      : undefined,
    acquired: r.acquired_count,
    used: r.used_count,
  }));
  return { events, coupons, daysInMonth };
}

/** カテゴリ → 色（KB ブランド準拠） */
export const EVENT_CATEGORY_STYLE: Record<string, { label: string; bg: string; text: string }> = {
  marathon: { label: "マラソン", bg: "var(--red)", text: "#fff" },
  point_day: { label: "ポイント倍率日", bg: "var(--navy)", text: "#fff" },
  wonderful_day: { label: "ワンダフルデー", bg: "var(--green-deep)", text: "#fff" },
  loyalty: { label: "感謝デー", bg: "var(--amber-deep)", text: "#fff" },
  other: { label: "その他", bg: "var(--ink-faint)", text: "#fff" },
};

export function categoryStyle(category: string | null | undefined) {
  if (!category) return EVENT_CATEGORY_STYLE.other;
  return EVENT_CATEGORY_STYLE[category] ?? EVENT_CATEGORY_STYLE.other;
}

/** start/end (YYYY-MM-DD HH:mm 等) を該当月の (1..daysInMonth) にクランプして日付範囲を返す */
export function dateRangeInMonth(yearMonth: string, start: string, end: string, daysInMonth: number): {
  startDay: number; endDay: number;
} {
  const [y, m] = yearMonth.split("-").map(Number);
  const monthStartMs = new Date(y, m - 1, 1, 0, 0).getTime();
  const monthEndMs = new Date(y, m - 1, daysInMonth, 23, 59).getTime();
  const sMs = Math.max(monthStartMs, new Date(start.replace(" ", "T")).getTime());
  const eMs = Math.min(monthEndMs, new Date(end.replace(" ", "T")).getTime());
  const startDay = new Date(sMs).getDate();
  const endDay = new Date(eMs).getDate();
  return { startDay: Math.max(1, startDay), endDay: Math.min(daysInMonth, endDay) };
}

/** AI 解説（ルールベース） */
export function buildPromotionSummary(events: PromotionItem[], coupons: PromotionItem[]) {
  const marathonCount = events.filter((e) => e.category === "marathon").length;
  const pointDayCount = events.filter((e) => e.category === "point_day").length;
  const wonderfulCount = events.filter((e) => e.category === "wonderful_day").length;
  const loyaltyCount = events.filter((e) => e.category === "loyalty").length;
  const couponCount = coupons.length;
  const usedSum = coupons.reduce((s, c) => s + (c.used ?? 0), 0);
  const acquiredSum = coupons.reduce((s, c) => s + (c.acquired ?? 0), 0);
  const useRate = acquiredSum > 0 ? (usedSum / acquiredSum) * 100 : null;

  // マラソンとクーポンの重なりを検出
  const marathonEvents = events.filter((e) => e.category === "marathon");
  const couponDuringMarathon: string[] = [];
  for (const c of coupons) {
    for (const me of marathonEvents) {
      const overlap = new Date(c.start.replace(" ", "T")) <= new Date(me.end.replace(" ", "T"))
        && new Date(c.end.replace(" ", "T")) >= new Date(me.start.replace(" ", "T"));
      if (overlap) { couponDuringMarathon.push(c.name); break; }
    }
  }

  const lines: string[] = [];
  lines.push(`楽天イベント計 **${events.length}件**（マラソン ${marathonCount} / ポイント倍率日 ${pointDayCount} / ワンダフル ${wonderfulCount} / 感謝デー ${loyaltyCount}）。`);
  lines.push(`自店舗クーポン **${couponCount}件** を発行。${useRate != null ? `クーポン利用率は **${useRate.toFixed(1)}%**（${usedSum.toLocaleString("ja-JP")} / ${acquiredSum.toLocaleString("ja-JP")}）。` : ""}`);
  if (couponDuringMarathon.length > 0) {
    lines.push(`マラソン期間中にクーポンを **${couponDuringMarathon.length}件** 重ねており、買いまわりブースト効果を狙う設計。`);
  } else if (marathonCount > 0 && couponCount > 0) {
    lines.push(`⚠️ マラソンが ${marathonCount}回ある月にクーポンが重なっていません。買いまわり期間中のクーポン発行で SPU 効果を最大化する余地があります。`);
  }

  const tone: "info" | "warning" | "alert" | "good" = couponDuringMarathon.length > 0 ? "good" : (marathonCount > 0 && couponCount === 0) ? "warning" : "info";
  const headline = `${events[0]?.start.slice(0, 7) ?? ""} の販促は **イベント ${events.length}件 + クーポン ${couponCount}件**${useRate != null ? `、クーポン利用率 **${useRate.toFixed(1)}%**` : ""}。`;
  return { tone, headline, lines };
}
