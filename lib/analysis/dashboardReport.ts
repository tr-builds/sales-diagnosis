/**
 * ダッシュボード 01「今月サマリー」のリポート形式 AI 分析。
 * 既存の generateSummary（findings/actions型）の上位互換として、
 * セクション+段落構成で店長が動けるレベルの詳細を提示。
 */
import type { AiReport } from "./reportTypes";
import type { OverallComparison, ContributionAnalysis } from "./overall";
import type { ChannelCompare } from "./trend";
import { formatYenFull, formatPct, sanitizeProductName } from "../utils";
import { getMonthlyContext, contextOneLine } from "./contextLoader";

function yoyText(yoy: number | null): string {
  if (yoy == null) return "—";
  const sign = yoy >= 0 ? "+" : "▲";
  return `${sign}${Math.abs(yoy * 100).toFixed(1)}%`;
}

function effectText(amount: number): string {
  const sign = amount >= 0 ? "+" : "▲";
  return `${sign}${formatYenFull(Math.abs(amount))}`;
}

export function buildDashboardReport(
  storeId: number,
  yearMonth: string,
  overall: OverallComparison,
  contribution: ContributionAnalysis,
  channels: ChannelCompare[],
): AiReport {
  const [y, m] = yearMonth.split("-").map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  const ctx = getMonthlyContext(
    `${y}-${String(m).padStart(2, "0")}-01`,
    `${y}-${String(m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`,
    storeId,
  );
  const ctxLine = contextOneLine(ctx);

  const yoySales = overall.yoy.sales;
  const yoyAccess = overall.yoy.access;
  const yoyCvr = overall.yoy.cvr;
  const yoyPrice = overall.yoy.avg_price;
  const salesUp = yoySales != null && yoySales >= 0;

  const effects = [
    { key: "アクセス" as const, value: overall.contribution.accessEffect, yoyVal: yoyAccess },
    { key: "CVR" as const, value: overall.contribution.cvrEffect, yoyVal: yoyCvr },
    { key: "客単価" as const, value: overall.contribution.priceEffect, yoyVal: yoyPrice },
  ];
  const sortedByAbs = [...effects].sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  const primary = sortedByAbs[0];
  const offsetter = effects.find(
    (e) => Math.sign(e.value) !== Math.sign(primary.value) && Math.abs(e.value) > Math.abs(primary.value) * 0.3,
  );

  const tone: AiReport["tone"] = salesUp ? "good" : Math.abs(yoySales ?? 0) > 0.1 ? "alert" : "warning";
  const headline = `${yearMonth} の売上は **${formatYenFull(overall.thisYear.sales)}**（昨年同月 ${formatYenFull(overall.lastYear.sales)}、昨対 **${yoyText(yoySales)}**）。${
    salesUp
      ? `**${primary.key} の改善**（${effectText(primary.value)}）が売上を引き上げる主因。`
      : `**${primary.key} の悪化**（${effectText(primary.value)}）が売上を押し下げる主因。${offsetter ? `一方で ${offsetter.key} の ${effectText(offsetter.value)} で部分的に相殺。` : ""}`
  }`;

  const sections: AiReport["sections"] = [];

  // I. 全体トレンド
  sections.push({
    eyebrow: "I",
    heading: "全体トレンド（売上と要素分解）",
    paragraphs: [
      `${yearMonth} の売上は **${formatYenFull(overall.thisYear.sales)}**（昨対 ${yoyText(yoySales)}）。${ctxLine ? `${ctxLine}。` : ""}`,
      `売上を「アクセス × CVR × 客単価」で逐次分解すると、**アクセス影響 ${effectText(overall.contribution.accessEffect)}**（昨対 ${yoyText(yoyAccess)}）、**CVR影響 ${effectText(overall.contribution.cvrEffect)}**（昨対 ${yoyText(yoyCvr)}）、**客単価影響 ${effectText(overall.contribution.priceEffect)}**（昨対 ${yoyText(yoyPrice)}）。最大寄与は **${primary.key}**${offsetter ? `で、${offsetter.key} が反対方向に相殺している。` : "が単独で売上を動かしている。"}`,
    ],
  });

  // II. 主因分析
  const primaryParas: string[] = [];
  const causeMap: Record<string, { good: string; bad: string }> = {
    "アクセス": {
      good: "広告投下強化・楽天検索順位の上昇・イベント集客 のいずれかが効いている可能性。**勝因の特定**：販促ログ・広告配信履歴・楽天検索順位を週次でモニタリングして再現性を担保。",
      bad: "**広告配信量の減少・楽天検索順位の低下・在庫切れによる露出減** が疑われる。/seo で楽天検索順位の確認候補リストを精査、/ads で出稿強度を見直し、/products で在庫切れ商品を即時確認。",
    },
    "CVR": {
      good: "**商品ページの改善・レビュー件数の蓄積・価格訴求** が奏功している可能性。同じ施策を他商品にも横展開する余地あり。",
      bad: "**価格上昇・レビュー悪化・サムネ変更・競合の安値参入** が疑われる。主力商品の楽天ページを開き、競合との比較・レビュー件数・★平均・在庫表示 を確認。",
    },
    "客単価": {
      good: "**高単価商品の販売増・セット販売の浸透・値引き縮小** が効いている。これらの仕組みを次月以降も継続。",
      bad: "**値引きクーポンの強化・単価の低いバリエーション中心の売れ行き** が疑われる。クーポン設計を見直し、送料無料ラインの引き上げ、まとめ買い特典の追加で AOV を改善。",
    },
  };
  primaryParas.push(`**主因**：${primary.key} の${primary.value >= 0 ? "改善" : "悪化"}（昨対 ${yoyText(primary.yoyVal)}、売上寄与 ${effectText(primary.value)}）。${primary.value >= 0 ? causeMap[primary.key].good : causeMap[primary.key].bad}`);
  if (offsetter) {
    primaryParas.push(`**相殺要素**：${offsetter.key} が ${effectText(offsetter.value)} で${offsetter.value >= 0 ? "売上を引き上げ" : "売上を引き下げ"}、主因を一部相殺している。両要素の差し引きで最終的な売上が決まる構造。`);
  }
  sections.push({
    eyebrow: "II",
    heading: "主因分析（何が売上を動かしたか）",
    paragraphs: primaryParas,
  });

  // III. 下落集中度
  if (contribution.totalDeclineDelta < 0) {
    const judgmentText = contribution.judgment === "individual"
      ? `下落の **${formatPct(contribution.topNContribution, 0)}** が上位${contribution.topN}商品に集中している。これは「**店舗全体の問題ではなく、特定の数商品で何かが起きている**」状態。個別商品ドリルダウンで原因を特定するのが最短ルート。`
      : contribution.judgment === "trend"
        ? `下落寄与が分散しており（TOP${contribution.topN}でも ${formatPct(contribution.topNContribution, 0)} のみ）、**店舗全体のトレンド変化**が背景にある。広告全体・SEO・季節要因・競合動向 を含む構造的な要因の可能性が高い。`
        : `下落は **特定商品と店舗全体の両方** で起きている（TOP${contribution.topN}で ${formatPct(contribution.topNContribution, 0)} カバー）。優先度は個別商品（短期効果が出やすい）、並行して全体トレンド（中長期対策）を見るのが効率的。`;
    const top3 = contribution.decliningProducts.slice(0, 3);
    const top3Names = top3.map((p, i) => `${i + 1}. **${sanitizeProductName(p.name).slice(0, 30)}**（${p.product_code}）：昨対 ${effectText(p.delta)}`);
    sections.push({
      eyebrow: "III",
      heading: "下落の集中度（個別 vs 全体）",
      paragraphs: [
        judgmentText,
        ...(top3.length > 0 ? [`**下落 TOP3 商品**：${top3Names.join(" / ")}。`] : []),
      ],
    });
  }

  // IV. チャネル別の状況
  const chTexts: string[] = [];
  for (const c of channels) {
    if (c.channel.key === "overall") continue;
    const cYoy = c.yoy.sales;
    if (cYoy == null) continue;
    const labelMap: Record<string, string> = { ad: "広告（RPP+TDA+CPA）", affiliate: "アフィリエイト", seo: "SEO・その他（残差）" };
    chTexts.push(`**${labelMap[c.channel.key] ?? c.channel.label}**：¥${formatYenFull(c.channel.sales).replace(" 円", "")}（昨対 ${yoyText(cYoy)}）`);
  }
  if (chTexts.length > 0) {
    sections.push({
      eyebrow: "IV",
      heading: "チャネル別の状況",
      paragraphs: [
        `売上をチャネル別に分解すると以下の通り。${chTexts.join(" / ")}。`,
        `最も悪化したチャネルから着手すると改善効率が高い。詳細は /ads・/affiliate・/seo の各画面でドリルダウン。`,
      ],
    });
  }

  // V. ネクストアクション
  const actionParas: string[] = [];
  if (!salesUp) {
    if (contribution.judgment === "individual" || contribution.judgment === "mixed") {
      actionParas.push(`**① 個別商品ドリルダウン**：下落 TOP3 商品の詳細ページを順に確認。各商品の主因（アクセス/CVR/客単価）を見て、原因別の打ち手（在庫補充・ページ改善・クーポン設計）を実行。`);
    }
    if (primary.key === "アクセス" && primary.value < 0) {
      actionParas.push(`**② アクセス対策**：/seo で楽天検索順位の確認候補リストを精査、/ads で広告出稿強度（上限CPC・KW）を見直し。`);
    } else if (primary.key === "CVR" && primary.value < 0) {
      actionParas.push(`**② CVR対策**：主力商品の楽天ページを実際に開き、訴求文・サムネ・レビュー・価格表示・競合との比較 を点検。`);
    } else if (primary.key === "客単価" && primary.value < 0) {
      actionParas.push(`**② 客単価対策**：クーポン割引率の見直し、送料無料ラインの引き上げ、まとめ買い特典の追加で AOV を改善。`);
    }
    if (contribution.judgment === "trend" || contribution.judgment === "mixed") {
      actionParas.push(`**③ 全体トレンド対策**：/trend で日次推移を確認し、月内のどの期間で悪化が大きいかを特定。販促カレンダー（/promotions）と突き合わせて、イベント設計の差を分析。`);
    }
  } else {
    actionParas.push(`**勝因の継続**：${primary.key} の改善（売上寄与 ${effectText(primary.value)}）が効いている。この成功要因を販促ログから抽出し、次月以降も再現できるようテンプレ化。`);
    if (contribution.decliningProducts.length > 0) {
      actionParas.push(`**死角の補強**：全体は好調でも個別下落商品はある。下落 TOP3 を確認して、勝ち筋の足を引っ張らないようテコ入れ。`);
    }
  }
  sections.push({
    eyebrow: "V",
    heading: "ネクストアクション（優先順位付き）",
    paragraphs: actionParas,
  });

  return { tone, headline, sections };
}
