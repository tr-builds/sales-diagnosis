import type { DailyPoint } from "./trend";
import type { EventOverlay } from "./eventOverlays";
import type { AiReport } from "./reportTypes";

export type TrendComment = {
  worstDate: string | null;
  worstDelta: number;
  bestDate: string | null;
  bestDelta: number;
  headline: string;
  detail: string;
  /** AiCommentBox 用：原因仮説と打ち手の構造化結果 */
  bullets: string[];
  tone: "info" | "warning" | "alert" | "good";
  /** リポート形式（AiReportSections 用、段落構成） */
  report: AiReport;
};

function findEventCovering(date: string, events: EventOverlay[]): EventOverlay | null {
  const d = date.slice(0, 10);
  return events.find((e) => d >= e.start.slice(0, 10) && d <= e.end.slice(0, 10)) ?? null;
}

function dayOfWeek(date: string): string {
  const d = new Date(date.replace(" ", "T"));
  return ["日", "月", "火", "水", "木", "金", "土"][d.getDay()];
}

/**
 * 日次データから「最大差分日の解説（原因仮説 + 打ち手）」を生成。
 * events を渡すとイベント期間との重なりを考慮した解説になる。
 * latestDataDate を渡すとそれより後の日付は未集計扱いで判定から除外する。
 */
export function buildTrendCommentary(
  points: DailyPoint[],
  metricLabel: string,
  formatValue: (v: number) => string,
  events: EventOverlay[] = [],
  latestDataDate: string | null = null,
): TrendComment {
  let worstDate: string | null = null;
  let worstDelta = 0;
  let bestDate: string | null = null;
  let bestDelta = 0;
  const latest = latestDataDate ? latestDataDate.slice(0, 10) : null;

  for (const p of points) {
    if (p.thisYear == null || p.lastYear == null) continue;
    // 未集計日（latestDataDate より後）は除外。データソースが期間全部出すため、0 で入る日がある
    if (latest && p.date.slice(0, 10) > latest) continue;
    // sales も lastYear も 0 はデータ不在の可能性高いので除外
    if (p.thisYear === 0 && p.lastYear === 0) continue;
    const delta = p.thisYear - p.lastYear;
    if (delta < worstDelta) { worstDelta = delta; worstDate = p.date; }
    if (delta > bestDelta) { bestDelta = delta; bestDate = p.date; }
  }

  if (!worstDate && !bestDate) {
    return { worstDate, worstDelta, bestDate, bestDelta, headline: "比較可能なデータがありません", detail: "", bullets: [], tone: "info" };
  }

  // 絶対値の大きい方を「最大差分日」として採用
  const absWorst = Math.abs(worstDelta);
  const absBest = Math.abs(bestDelta);
  const isWorstBigger = absWorst >= absBest;
  const topDate = isWorstBigger ? worstDate : bestDate;
  const topDelta = isWorstBigger ? worstDelta : bestDelta;
  const topEvent = topDate ? findEventCovering(topDate, events) : null;
  const dow = topDate ? dayOfWeek(topDate) : "";

  // 直近トレンド（最終週 vs 月初週）
  const validPts = points.filter((p) => p.thisYear != null && p.lastYear != null);
  const recent = validPts.slice(-7);
  const initial = validPts.slice(0, 7);
  const recentAvg = recent.length > 0
    ? recent.reduce((s, p) => s + ((p.thisYear ?? 0) - (p.lastYear ?? 0)), 0) / recent.length : 0;
  const initialAvg = initial.length > 0
    ? initial.reduce((s, p) => s + ((p.thisYear ?? 0) - (p.lastYear ?? 0)), 0) / initial.length : 0;
  const trendDirection = recentAvg < initialAvg - Math.abs(initialAvg) * 0.2 ? "下降"
                        : recentAvg > initialAvg + Math.abs(initialAvg) * 0.2 ? "上昇" : "横ばい";

  // ヘッドライン
  const sign = topDelta >= 0 ? "+" : "▲";
  const direction = topDelta >= 0 ? "好調" : "悪化";
  const tone: TrendComment["tone"] = topDelta >= 0 ? "good" : Math.abs(topDelta) > 200_000 ? "alert" : "warning";
  const headline = `${metricLabel}の昨対差分が最も大きかったのは **${topDate?.slice(5).replace("-", "/")}（${dow}）** で、**${sign}${formatValue(Math.abs(topDelta))}** の${direction}。`;

  // 原因仮説
  const bullets: string[] = [];
  if (topEvent) {
    bullets.push(`**原因仮説**：この日は「**${topEvent.short ?? topEvent.label ?? "楽天イベント"}**」期間中。${topDelta >= 0 ? "イベント特需で売上が押し上がった可能性が高い。" : "イベント期待値に対し実績が下振れ、施策不発の可能性。"}`);
  } else if (dow === "土" || dow === "日") {
    bullets.push(`**原因仮説**：週末（${dow}曜）で需要が集中する曜日。${topDelta >= 0 ? "週末訴求が成功した可能性。" : "週末訴求の弱さ・競合露出に押された可能性。"}`);
  } else {
    bullets.push(`**原因仮説**：${dow}曜で平日。${topDelta >= 0 ? "メルマガ配信・特集露出など単発施策が当たった可能性。" : "在庫切れ・販売停止・広告停止など、その日固有の要因を確認推奨。"}`);
  }

  // 両端の対比（最大悪化 vs 最大好調が両方ある場合）
  if (worstDate && bestDate && worstDate !== bestDate) {
    const worstDow = dayOfWeek(worstDate);
    const bestDow = dayOfWeek(bestDate);
    bullets.push(`**もう一方の端**：${isWorstBigger ? "最大好調日" : "最大悪化日"}は **${(isWorstBigger ? bestDate : worstDate).slice(5).replace("-", "/")}（${isWorstBigger ? bestDow : worstDow}）**（昨対 ${isWorstBigger ? "+" : "▲"}${formatValue(Math.abs(isWorstBigger ? bestDelta : worstDelta))}）。両日の販促条件の違いに注目。`);
  }

  // 直近トレンドの言及
  if (trendDirection === "下降") {
    bullets.push(`**全体傾向**：直近1週間の${metricLabel}は月初に比べて **下降傾向**。慢性的な悪化要因（楽天検索順位低下・競合参入等）の可能性あり、原因深掘りが必要。`);
  } else if (trendDirection === "上昇") {
    bullets.push(`**全体傾向**：直近1週間は月初より **回復・上昇傾向**。月初の悪化要因は解消され、好調モードに入っている。`);
  } else {
    bullets.push(`**全体傾向**：直近1週間と月初で大きな差なし。**横ばい**で安定。`);
  }

  // 打ち手
  if (topDelta >= 0) {
    bullets.push(`**今後の打ち手**：好調要因（${topEvent ? "同種のイベント期間" : dow === "土" || dow === "日" ? "週末訴求" : "施策・配信"}）を**次月以降も継続**。何が効いたかを ${topDate?.slice(5)} の販促ログ・メルマガ配信履歴で確認し、再現性を担保する。`);
  } else {
    bullets.push(`**今後の打ち手**：① ${topDate?.slice(5)} の在庫・販売停止・広告稼働状況をまず確認 → ② 商品別ドリルダウンで下落主因商品を特定 → ③ ${trendDirection === "下降" ? "慢性悪化なら楽天検索順位や CVR を /seo・/products で精査" : "単発要因なら同様事象の再発防止策"}。`);
  }

  // === リポート形式（sections）===
  const sumValid = validPts.reduce((s, p) => s + ((p.thisYear ?? 0) - (p.lastYear ?? 0)), 0);
  const sumOverallText = sumValid >= 0 ? `+${formatValue(sumValid)}` : `▲${formatValue(Math.abs(sumValid))}`;
  const totalCur = validPts.reduce((s, p) => s + (p.thisYear ?? 0), 0);
  const totalLy = validPts.reduce((s, p) => s + (p.lastYear ?? 0), 0);
  const overallYoy = totalLy > 0 ? (totalCur - totalLy) / totalLy : null;
  const overallYoyText = overallYoy != null ? `${overallYoy >= 0 ? "+" : "▲"}${(Math.abs(overallYoy) * 100).toFixed(1)}%` : "—";

  const sections: AiReport["sections"] = [];

  // I. 全体トレンド
  sections.push({
    eyebrow: "I",
    heading: "全体トレンド（月内累計）",
    paragraphs: [
      `月内 ${validPts.length}日 の${metricLabel}累計は **${formatValue(totalCur)}**、昨年同期間 **${formatValue(totalLy)}** に対し **${overallYoyText}**。日次差分の合計は **${sumOverallText}**。`,
      `直近1週間は **${trendDirection}** の流れ。${
        trendDirection === "下降" ? "月初に比べ悪化しており、慢性的要因（楽天検索順位低下・競合参入・季節後退）の精査が必要。"
        : trendDirection === "上昇" ? "月初の悪化要因が解消し、月後半に向け好調モードに入っている。"
        : "月初・月末で大きな差はなく安定推移。突発要因も限定的。"
      }`,
    ],
  });

  // II. 最大差分日の解説
  if (topDate) {
    sections.push({
      eyebrow: "II",
      heading: "最大差分日のハイライト",
      paragraphs: [
        `昨対差分が最も大きかったのは **${topDate.slice(5).replace("-", "/")}（${dow}曜）** で、**${sign}${formatValue(Math.abs(topDelta))}** の${direction}。${topEvent ? `この日は「**${topEvent.short ?? topEvent.label ?? "楽天イベント"}**」期間中で、` : "この日はイベント外で、"}${
          topDelta >= 0
            ? topEvent ? "イベント特需が売上を押し上げた典型例。" : "メルマガ配信・特集露出など単発施策が当たった可能性が高い。"
            : topEvent ? "イベント期待値に対し実績が下振れ、施策不発の可能性。" : "在庫切れ・販売停止・広告停止など、その日固有の要因を要確認。"
        }`,
        worstDate && bestDate && worstDate !== bestDate
          ? `もう一方の端は **${(isWorstBigger ? bestDate : worstDate).slice(5).replace("-", "/")}（${dayOfWeek(isWorstBigger ? bestDate : worstDate)}曜）** で **${isWorstBigger ? "+" : "▲"}${formatValue(Math.abs(isWorstBigger ? bestDelta : worstDelta))}**。両日の販促条件（出稿/配信/イベント帯）の違いを比較すると、月内の勝ち負けパターンが見えてくる。`
          : `差分が同方向のみで、月内に大きな逆転日は見られない。`,
      ],
    });
  }

  // III. 原因仮説と次の打ち手
  const actionParas: string[] = [];
  if (topDelta >= 0) {
    actionParas.push(`好調要因（${topEvent ? "同種のイベント期間" : dow === "土" || dow === "日" ? "週末訴求" : "施策・配信"}）を **次月以降も継続**。${topDate?.slice(5)} の販促ログ・メルマガ配信履歴・KW別実績を確認し、勝因の再現性を担保する。`);
  } else {
    actionParas.push(`**最優先**：${topDate?.slice(5)} の在庫・販売停止・広告稼働状況を即時確認。停止商品があればその日の売上欠落を特定。`);
    actionParas.push(`**続いて**：商品別ドリルダウン（/products）で下落主因商品を特定。${trendDirection === "下降" ? "慢性悪化と判定される場合は、/seo で楽天検索順位確認候補リスト、/ads で出稿強度を並行精査。" : "単発要因なら、同様事象の再発防止策（在庫補充ルール・広告停止アラート）を整備。"}`);
  }
  if (trendDirection === "下降") {
    actionParas.push(`**直近1週間が下降傾向のため**：月末に向けて状況が悪化する可能性が高い。月末締めの売上目標との乖離を見越し、即時対策を週中までに実行すること。`);
  }
  sections.push({
    eyebrow: "III",
    heading: "原因仮説と打ち手（優先順位付き）",
    paragraphs: actionParas,
  });

  return {
    worstDate, worstDelta, bestDate, bestDelta,
    headline,
    detail: bullets.join(" "),
    bullets,
    tone,
    report: { tone, headline, sections },
  };
}
