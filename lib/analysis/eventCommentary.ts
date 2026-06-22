/**
 * イベント比較の AI 解説（純粋関数、DB アクセスなし）。
 * client component から import 可能なよう events.ts から分離。
 * 同じシグネチャを保ち、events.ts は re-export だけにする。
 */
import type { RakutenEvent, EventMetrics } from "./events";

/**
 * 2つのイベント期間の比較に対する AI 解説（ルールベース）。
 * - A を「新しい / 基準」、B を「過去 / 対比対象」として読み解く
 * - 売上の差分を「アクセス × CVR × 客単価」の逐次分解で原因を推定
 * - tone は売上差の規模で決定
 */
export function buildEventCompareSummary(
  evA: RakutenEvent, mA: EventMetrics,
  evB: RakutenEvent, mB: EventMetrics,
): { tone: "info" | "warning" | "alert" | "good"; headline: string; lines: string[]; topDriver: "access" | "cvr" | "avg_price" | "days" | null } {
  const lines: string[] = [];

  const salesDiff = mA.sales - mB.sales;
  const salesYoy = mB.sales > 0 ? salesDiff / mB.sales : null;
  const accessYoy = mB.access > 0 ? (mA.access - mB.access) / mB.access : null;
  const cvrYoy = mB.cvr > 0 ? (mA.cvr - mB.cvr) / mB.cvr : null;
  const avgPriceYoy = mB.avg_price > 0 ? (mA.avg_price - mB.avg_price) / mB.avg_price : null;
  const daysDiff = mA.days - mB.days;

  let tone: "info" | "warning" | "alert" | "good" = "info";
  if (salesYoy != null) {
    if (salesYoy >= 0.10) tone = "good";
    else if (salesYoy <= -0.20) tone = "alert";
    else if (salesYoy <= -0.05) tone = "warning";
  }

  const contribAccess = (mA.access - mB.access) * mB.cvr * mB.avg_price;
  const contribCvr = mA.access * (mA.cvr - mB.cvr) * mB.avg_price;
  const contribAvgPrice = mA.access * mA.cvr * (mA.avg_price - mB.avg_price);

  const salesPerDayA = mA.days > 0 ? mA.sales / mA.days : 0;
  const salesPerDayB = mB.days > 0 ? mB.sales / mB.days : 0;
  const dailyDiff = salesPerDayB > 0 ? (salesPerDayA - salesPerDayB) / salesPerDayB : null;

  const sign = salesDiff >= 0 ? "▲" : "▼";
  const salesYoyText = salesYoy != null ? `${sign}${Math.abs(salesYoy * 100).toFixed(1)}%` : "—";
  const dailyText = dailyDiff != null ? `${dailyDiff >= 0 ? "▲" : "▼"}${Math.abs(dailyDiff * 100).toFixed(1)}%` : "—";
  const headline = `**${evA.event_name}** の売上は **${Math.round(mA.sales).toLocaleString("ja-JP")}円**、**${evB.event_name}** との差は **${salesYoyText}**（1日あたり比較では **${dailyText}**）。`;

  if (Math.abs(daysDiff) >= 2) {
    lines.push(`⚠️ 期間長が異なります（A: ${mA.days}日 / B: ${mB.days}日、差 ${daysDiff >= 0 ? "+" : ""}${daysDiff}日）。総額比較より **1日あたり ${dailyText}** で読むのが妥当。`);
  }

  if (mB.sales > 0) {
    const contribs = [
      { name: "アクセス", yoy: accessYoy, amount: contribAccess },
      { name: "CVR", yoy: cvrYoy, amount: contribCvr },
      { name: "客単価", yoy: avgPriceYoy, amount: contribAvgPrice },
    ];
    contribs.forEach((c) => {
      if (c.yoy == null) return;
      const s = c.yoy >= 0 ? "▲" : "▼";
      const amt = c.amount >= 0 ? `+${Math.round(c.amount).toLocaleString("ja-JP")}円` : `${Math.round(c.amount).toLocaleString("ja-JP")}円`;
      lines.push(`**${c.name}** は **${s}${Math.abs(c.yoy * 100).toFixed(1)}%** （売上寄与 ${amt}）。`);
    });
  }

  const absContribs = [
    { key: "access" as const, abs: Math.abs(contribAccess) },
    { key: "cvr" as const, abs: Math.abs(contribCvr) },
    { key: "avg_price" as const, abs: Math.abs(contribAvgPrice) },
  ].sort((a, b) => b.abs - a.abs);
  const topDriver = absContribs[0]?.abs > 0 ? absContribs[0].key : null;

  if (topDriver && salesYoy != null && salesYoy < -0.05) {
    const proposals: Record<typeof topDriver, string> = {
      access: "**アクセス減が最大要因**。RPP / TDA の出稿強度・キーワード見直し、楽天検索順位の確認、CRMメルマガの配信日見直しを検討。",
      cvr: "**CVR悪化が最大要因**。商品ページの訴求・サムネ・レビュー量、価格・ポイント設計、特集ページからの動線（離脱箇所）を確認。",
      avg_price: "**客単価低下が最大要因**。クロスセル・送料無料ラインの再設定・まとめ買いクーポンで AOV を引き上げる余地。",
    };
    lines.push(proposals[topDriver]);
  } else if (topDriver && salesYoy != null && salesYoy > 0.10) {
    const wins: Record<typeof topDriver, string> = {
      access: "**アクセス増が成功要因**。集客施策を継続・他イベントへ横展開を検討。",
      cvr: "**CVR改善が成功要因**。ページ改善内容を他商品にも適用する余地。",
      avg_price: "**客単価上昇が成功要因**。クロスセル・上位商品誘導が効いているため設計を残す。",
    };
    lines.push(wins[topDriver]);
  }

  return { tone, headline, lines, topDriver };
}

/**
 * イベント比較のリポート版（4セクション構成）。
 * AiReportSections で描画する。
 */
export function buildEventCompareReport(
  evA: RakutenEvent, mA: EventMetrics,
  evB: RakutenEvent, mB: EventMetrics,
): import("./reportTypes").AiReport {
  const fy = (v: number) => Math.round(v).toLocaleString("ja-JP");
  const salesDiff = mA.sales - mB.sales;
  const salesYoy = mB.sales > 0 ? salesDiff / mB.sales : null;
  const accessYoy = mB.access > 0 ? (mA.access - mB.access) / mB.access : null;
  const cvrYoy = mB.cvr > 0 ? (mA.cvr - mB.cvr) / mB.cvr : null;
  const avgPriceYoy = mB.avg_price > 0 ? (mA.avg_price - mB.avg_price) / mB.avg_price : null;
  const daysDiff = mA.days - mB.days;

  const contribAccess = (mA.access - mB.access) * mB.cvr * mB.avg_price;
  const contribCvr = mA.access * (mA.cvr - mB.cvr) * mB.avg_price;
  const contribAvgPrice = mA.access * mA.cvr * (mA.avg_price - mB.avg_price);

  const salesPerDayA = mA.days > 0 ? mA.sales / mA.days : 0;
  const salesPerDayB = mB.days > 0 ? mB.sales / mB.days : 0;
  const dailyDiff = salesPerDayB > 0 ? (salesPerDayA - salesPerDayB) / salesPerDayB : null;

  const absContribs = [
    { key: "access" as const, label: "アクセス", value: contribAccess, yoy: accessYoy },
    { key: "cvr" as const, label: "CVR", value: contribCvr, yoy: cvrYoy },
    { key: "avg_price" as const, label: "客単価", value: contribAvgPrice, yoy: avgPriceYoy },
  ].sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  const topDriver = absContribs[0];

  let tone: import("./reportTypes").AiReport["tone"] = "info";
  if (salesYoy != null) {
    if (salesYoy >= 0.10) tone = "good";
    else if (salesYoy <= -0.20) tone = "alert";
    else if (salesYoy <= -0.05) tone = "warning";
  }

  const sign = salesDiff >= 0 ? "+" : "▲";
  const salesYoyText = salesYoy != null ? `${sign}${Math.abs(salesYoy * 100).toFixed(1)}%` : "—";
  const dailyText = dailyDiff != null ? `${dailyDiff >= 0 ? "+" : "▲"}${Math.abs(dailyDiff * 100).toFixed(1)}%` : "—";
  const headline = `**${evA.event_name}**（${mA.days}日間）の売上 **¥${fy(mA.sales)}**、**${evB.event_name}**（${mB.days}日間）との差は **${salesYoyText}**（1日あたり比較では **${dailyText}**）。`;

  const sections: import("./reportTypes").AiReport["sections"] = [];

  // I. イベント比較サマリー
  sections.push({
    eyebrow: "I",
    heading: "イベント比較サマリー",
    paragraphs: [
      `**今期イベント**：${evA.event_name}（${evA.start_at.slice(0, 10)}〜${evA.end_at.slice(0, 10)}、${mA.days}日間）— 売上 ¥${fy(mA.sales)} / アクセス ${mA.access.toLocaleString("ja-JP")} / CVR ${(mA.cvr * 100).toFixed(2)}% / 客単価 ¥${fy(mA.avg_price)}。`,
      `**対比イベント**：${evB.event_name}（${evB.start_at.slice(0, 10)}〜${evB.end_at.slice(0, 10)}、${mB.days}日間）— 売上 ¥${fy(mB.sales)} / アクセス ${mB.access.toLocaleString("ja-JP")} / CVR ${(mB.cvr * 100).toFixed(2)}% / 客単価 ¥${fy(mB.avg_price)}。`,
      Math.abs(daysDiff) >= 2
        ? `⚠️ **期間長が異なる**（差 ${daysDiff >= 0 ? "+" : ""}${daysDiff}日）。総額比較ではなく **1日あたり ${dailyText}** で評価するのが妥当。`
        : `期間長は同等（差 ${daysDiff >= 0 ? "+" : ""}${daysDiff}日）。総額比較で十分。`,
    ],
  });

  // II. 売上の要素分解
  const decomposeParas: string[] = [];
  for (const c of absContribs) {
    if (c.yoy == null) continue;
    const s = c.yoy >= 0 ? "+" : "▲";
    const amt = c.value >= 0 ? `+¥${fy(c.value)}` : `▲¥${fy(Math.abs(c.value))}`;
    decomposeParas.push(`**${c.label}**：${s}${Math.abs(c.yoy * 100).toFixed(1)}% の変化、売上寄与 **${amt}**。`);
  }
  if (decomposeParas.length > 0) {
    decomposeParas.unshift(`売上差分 ${salesYoyText} を「アクセス × CVR × 客単価」で逐次分解すると以下の寄与となる。最大寄与は **${topDriver.label}**。`);
    sections.push({
      eyebrow: "II",
      heading: "売上差分の要素分解（アクセス × CVR × 客単価）",
      paragraphs: decomposeParas,
    });
  }

  // III. 原因仮説
  const causeParas: string[] = [];
  if (salesYoy != null && salesYoy < -0.05 && topDriver.value < 0) {
    const causeMap: Record<string, string> = {
      access: `**アクセス減**が最大要因。RPP / TDA の出稿強度・キーワード相性、楽天検索順位、CRMメルマガ配信日 のいずれかでイベント期待値に届かなかった。イベント前の露出設計（メルマガ告知・特集枠）を強化する余地。`,
      cvr: `**CVR悪化**が最大要因。商品ページの訴求文・サムネ画像・レビュー量、価格・ポイント設計、特集ページからの動線（離脱箇所）の見直しが必要。イベント期待値で集客した訪問者を購買に繋げる設計力。`,
      avg_price: `**客単価低下**が最大要因。値引き過多・低価格品への流入偏り・送料無料ライン未到達 が原因。クロスセル特典、送料無料ラインの引き上げで AOV を改善する余地。`,
    };
    causeParas.push(causeMap[topDriver.key]);
  } else if (salesYoy != null && salesYoy > 0.10 && topDriver.value > 0) {
    const winMap: Record<string, string> = {
      access: `**アクセス増**が成功要因。集客施策（広告・メルマガ・楽天検索順位）が当たっている。次イベントへの横展開、関連商品への波及効果も期待できる。`,
      cvr: `**CVR改善**が成功要因。商品ページ改善・レビュー獲得・在庫安定 のいずれかが効いている。同じパターンを他商品にも適用する余地。`,
      avg_price: `**客単価上昇**が成功要因。クロスセル・上位商品誘導 が効いている。送料無料ラインの設計や特典セットの組合せをそのまま継続する。`,
    };
    causeParas.push(winMap[topDriver.key]);
  } else {
    causeParas.push(`差分は中立圏内。特筆すべき要因は見られず、イベント条件が概ね均衡。`);
  }
  sections.push({
    eyebrow: "III",
    heading: "原因仮説（主因の特定）",
    paragraphs: causeParas,
  });

  // IV. ネクストアクション
  const actionParas: string[] = [];
  if (salesYoy != null && salesYoy < -0.05) {
    if (topDriver.key === "access") actionParas.push(`**最優先**：次イベント前のメルマガ告知タイミング・配信回数を増やし、RPP のイベント時 CPC を引き上げて事前告知 → 当日露出を強化。`);
    if (topDriver.key === "cvr") actionParas.push(`**最優先**：勝ち筋商品の商品ページを点検し、訴求文・サムネ・レビュー・価格表示を改善。次イベント前に修正を完了させる。`);
    if (topDriver.key === "avg_price") actionParas.push(`**最優先**：次イベントは「まとめ買い特典」「2点目半額」「送料無料ライン引き上げ + 送料込み価格訴求」など、客単価を引き上げる仕組みを設計。`);
  } else if (salesYoy != null && salesYoy > 0.10) {
    actionParas.push(`**勝因の継続**：何が効いたかを販促ログ（クーポン・メルマガ・広告配信）で記録し、次イベント以降も同条件を再現できるようテンプレ化。`);
  }
  actionParas.push(`**店長メモへの記録**：このイベントの所感（実際の現場感・予想外の動き）を画面下のメモエリアに記録。来年同イベントの比較材料になる。`);
  sections.push({
    eyebrow: "IV",
    heading: "ネクストアクション",
    paragraphs: actionParas,
  });

  return { tone, headline, sections };
}
