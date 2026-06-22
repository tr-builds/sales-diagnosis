import { getDb } from "../db";

/**
 * AI分析サマリーの背景情報として、対象月のイベントとクーポンを取得。
 * 「客単価が落ちたのはマラソン期の20%クーポンが効いたため」など、文脈ヒントを生成。
 */
export type MonthlyContext = {
  events: Array<{ title: string; short: string; days: number; category: string | null }>;
  coupons: Array<{ name: string; discount_type: string | null; discount_value: number | null; target_type: string | null; start: string; end: string }>;
  hasMarathon: boolean;
  hasSuperSale: boolean;
  totalCouponDays: number;
};

function shorten(title: string): string {
  if (title.includes("マラソン")) return "マラソン";
  if (title.includes("スーパーSALE") || title.includes("スーパーセール")) return "スーパーSALE";
  if (title.includes("ワンダフル")) return "ワンダフルデー";
  if (title.includes("ご愛顧感謝")) return "ご愛顧感謝デー";
  return title.slice(0, 14);
}

export function getMonthlyContext(periodStart: string, periodEnd: string, storeId: number): MonthlyContext {
  const db = getDb();

  // 期間に重なる楽天イベント（マラソン・スーパーSALE 中心）
  const evRows = db
    .prepare(
      `SELECT event_name, start_at, end_at, category
       FROM rakuten_events
       WHERE substr(start_at, 1, 10) <= ? AND substr(end_at, 1, 10) >= ?
         AND category IN ('marathon', 'super_sale')
       ORDER BY start_at`,
    )
    .all(periodEnd, periodStart) as Array<{ event_name: string; start_at: string; end_at: string; category: string | null }>;
  const events = evRows.map((e) => {
    const s = new Date(e.start_at.slice(0, 10));
    const en = new Date(e.end_at.slice(0, 10));
    const days = Math.max(1, Math.round((en.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1);
    return { title: e.event_name, short: shorten(e.event_name), days, category: e.category };
  });

  // 期間に重なるクーポン
  const cpRows = db
    .prepare(
      `SELECT coupon_name, discount_type, discount_value, target_type, start_at, end_at
       FROM coupons
       WHERE store_id = ? AND substr(start_at, 1, 10) <= ? AND substr(end_at, 1, 10) >= ?
       ORDER BY start_at`,
    )
    .all(storeId, periodEnd, periodStart) as Array<{
    coupon_name: string;
    discount_type: string | null;
    discount_value: number | null;
    target_type: string | null;
    start_at: string;
    end_at: string;
  }>;
  const coupons = cpRows.map((c) => ({
    name: c.coupon_name,
    discount_type: c.discount_type,
    discount_value: c.discount_value,
    target_type: c.target_type,
    start: c.start_at.slice(0, 10),
    end: c.end_at.slice(0, 10),
  }));

  const totalCouponDays = coupons.reduce((s, c) => {
    const a = new Date(c.start);
    const b = new Date(c.end);
    const d = Math.max(1, Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24)) + 1);
    return s + d;
  }, 0);

  return {
    events,
    coupons,
    hasMarathon: events.some((e) => e.category === "marathon"),
    hasSuperSale: events.some((e) => e.category === "super_sale"),
    totalCouponDays,
  };
}

/** AI 分析向け：1行で文脈を返す */
export function contextOneLine(ctx: MonthlyContext): string | null {
  const parts: string[] = [];
  if (ctx.events.length > 0) {
    const evNames = ctx.events.map((e) => e.short).join("・");
    const totalDays = ctx.events.reduce((s, e) => s + e.days, 0);
    parts.push(`楽天イベントが ${ctx.events.length} 件（${evNames}、合計約${totalDays}日）`);
  }
  if (ctx.coupons.length > 0) {
    const pctCoupons = ctx.coupons.filter((c) => c.discount_type === "率");
    const yenCoupons = ctx.coupons.filter((c) => c.discount_type === "額");
    const samples: string[] = [];
    if (pctCoupons.length > 0) {
      const maxPct = Math.max(...pctCoupons.map((c) => c.discount_value ?? 0));
      samples.push(`${pctCoupons.length}件の%OFFクーポン（最大${maxPct}%）`);
    }
    if (yenCoupons.length > 0) {
      const maxYen = Math.max(...yenCoupons.map((c) => c.discount_value ?? 0));
      samples.push(`${yenCoupons.length}件の円OFFクーポン（最大${maxYen.toLocaleString("ja-JP")}円）`);
    }
    parts.push(`クーポンは ${samples.join("、")} を配布`);
  }
  if (parts.length === 0) return null;
  return parts.join(" / ");
}
