/**
 * SEO・その他チャネル分析の AI リポート。
 * 残差ロジック（全体 − 広告 − アフィリエイト）から、楽天検索順位や CRM 起点の打ち手を提示。
 */
import type { AiReport } from "./reportTypes";
import type { SeoProductRow, SeoCheckCandidate, SeoMonthlyPoint } from "./seo";

const fy = (v: number) => Math.round(v).toLocaleString("ja-JP");

export function buildSeoReport(
  targetYM: string,
  lastYearYM: string,
  curMonth: SeoMonthlyPoint | undefined,
  lyMonth: SeoMonthlyPoint | undefined,
  products: SeoProductRow[],
  checkList: SeoCheckCandidate[],
): AiReport {
  const curSeo = curMonth?.seo_sales ?? 0;
  const lySeo = lyMonth?.seo_sales ?? 0;
  const curOverall = curMonth?.overall_sales ?? 0;
  const lyOverall = lyMonth?.overall_sales ?? 0;
  const curAd = curMonth?.ad_sales ?? 0;
  const lyAd = lyMonth?.ad_sales ?? 0;
  const curAff = curMonth?.affiliate_sales ?? 0;
  const lyAff = lyMonth?.affiliate_sales ?? 0;

  const seoYoy = lySeo > 0 ? (curSeo - lySeo) / lySeo : null;
  const overallYoy = lyOverall > 0 ? (curOverall - lyOverall) / lyOverall : null;
  const adYoy = lyAd > 0 ? (curAd - lyAd) / lyAd : null;
  const affYoy = lyAff > 0 ? (curAff - lyAff) / lyAff : null;
  const seoShare = curOverall > 0 ? curSeo / curOverall : 0;
  const lySeoShare = lyOverall > 0 ? lySeo / lyOverall : 0;

  const tone: AiReport["tone"] = seoYoy == null ? "info"
    : seoYoy < -0.20 ? "alert"
    : seoYoy < -0.05 ? "warning"
    : seoYoy >= 0.10 ? "good"
    : "info";

  const seoYoyText = seoYoy != null ? `${seoYoy >= 0 ? "+" : "▲"}${(Math.abs(seoYoy) * 100).toFixed(1)}%` : "—";
  const headline = `**SEO・その他チャネル**（残差ロジック）の売上は **¥${fy(curSeo)}**（昨年 ¥${fy(lySeo)}、昨対 ${seoYoyText}）。全体売上に占める比率は **${(seoShare * 100).toFixed(0)}%**（昨年 ${(lySeoShare * 100).toFixed(0)}%）。`;

  const sections: AiReport["sections"] = [];

  // I. チャネル構成
  sections.push({
    eyebrow: "I",
    heading: "売上のチャネル構成（残差ロジック）",
    paragraphs: [
      `${targetYM} の売上は **¥${fy(curOverall)}**（昨対 ${overallYoy != null ? (overallYoy >= 0 ? "+" : "▲") + Math.abs(overallYoy * 100).toFixed(1) + "%" : "—"}）。内訳は **広告 ¥${fy(curAd)}**（${adYoy != null ? (adYoy >= 0 ? "+" : "▲") + Math.abs(adYoy * 100).toFixed(1) + "%" : "—"}）、**アフィリ ¥${fy(curAff)}**（${affYoy != null ? (affYoy >= 0 ? "+" : "▲") + Math.abs(affYoy * 100).toFixed(1) + "%" : "—"}）、**SEO・その他（残差） ¥${fy(curSeo)}**（${seoYoyText}）。`,
      `SEO・その他は **楽天TOP・カテゴリ・特集・直接流入・CRMメルマガ** などを含む残差。${
        seoYoy != null && seoYoy < -0.10
          ? "**昨対▲10%超の減少**。楽天検索順位の低下、特集露出の減少、CRM配信頻度低下のいずれかが背景。最重要チャネル（売上比率最大の場合が多い）の悪化は早期対応が必要。"
          : seoYoy != null && seoYoy >= 0.10
            ? "**昨対+10%超の好調**。検索順位の上昇や特集枠の獲得が当たっている可能性。継続的な投資をすべき領域。"
            : "概ね横ばい。日次の変動と短期トレンドを継続観察。"
      }`,
    ],
  });

  // II. 商品別 SEO 売上の集中度
  if (products.length > 0) {
    const sortedBySeo = [...products].sort((a, b) => b.seo_sales - a.seo_sales);
    const top3 = sortedBySeo.slice(0, 3);
    const top3Sum = top3.reduce((s, p) => s + p.seo_sales, 0);
    const totalSeo = sortedBySeo.reduce((s, p) => s + p.seo_sales, 0);
    const top3Share = totalSeo > 0 ? top3Sum / totalSeo : 0;
    const lines = top3.map((p, i) => `**${i + 1}. ${(p.name ?? p.product_code).slice(0, 36)}**（${p.product_code}）：SEO売上 **¥${fy(p.seo_sales)}**${p.yoy_seo_sales != null ? `（昨対 ${p.yoy_seo_sales >= 0 ? "+" : "▲"}${Math.abs(p.yoy_seo_sales * 100).toFixed(0)}%）` : ""}`);
    sections.push({
      eyebrow: "II",
      heading: "商品別 SEO売上 TOP3",
      paragraphs: [
        `SEO・その他チャネル経由の売上上位3商品で全体の **${(top3Share * 100).toFixed(0)}%** を占める。これらは検索・カテゴリ流入の主軸。`,
        ...lines,
      ],
    });
  }

  // III. 検索順位 確認候補
  if (checkList.length > 0) {
    const top3 = checkList.slice(0, 3).map((c) => `**${(c.name ?? c.product_code).slice(0, 28)}**（${c.product_code}：アクセス ${c.this_overall_access.toLocaleString("ja-JP")} ← ${c.last_overall_access.toLocaleString("ja-JP")}、${(c.yoy_access * 100).toFixed(0)}%）`);
    sections.push({
      eyebrow: "III",
      heading: "⚠️ 楽天検索順位の確認が必要な商品",
      paragraphs: [
        `「広告アクセスは維持できているのに全体アクセスが大きく減った」商品が **${checkList.length}件** 検出された。これは広告以外の流入（楽天検索順位・カテゴリ・特集）が落ちたサインで、楽天検索順位の低下が最も疑われる。`,
        ...top3,
        `**即時対応**：上記商品の主要 KW で楽天検索（search.rakuten.co.jp）を実行し、自社商品の表示順位を目視確認。順位が落ちている場合は、タイトル KW・商品キャッチコピー・商品説明文の見直し、レビュー獲得施策の強化、サムネ画像の改善 を優先実施。`,
      ],
    });
  }

  // IV. ネクストアクション
  const actionParas: string[] = [];
  if (checkList.length > 0) {
    actionParas.push(`**最優先**：上記「楽天検索順位の確認が必要な商品」リストの上位 3-5 件について、楽天検索 + 順位確認 を本日中に実施。順位低下が確認されたら、タイトル・サムネ・KW を見直し。`);
  }
  if (seoYoy != null && seoYoy < -0.10) {
    actionParas.push(`**SEO チャネル悪化への対策**：①CRM メルマガの配信頻度・対象商品の見直し（既存顧客の再訪を促進）、②楽天 RPP のブランド KW 出稿で検索流入を補強、③カテゴリページ・特集枠への露出強化（楽天担当との交渉）。`);
  } else if (seoYoy != null && seoYoy >= 0.05) {
    actionParas.push(`**好調維持の継続**：好調商品の検索順位を週次でモニタリング、レビュー獲得施策を継続。同種商品（カテゴリ内の関連商品）への横展開も検討。`);
  }
  actionParas.push(`**チャネルメモの活用**：このページ末尾の「店長メモ」に、今月の SEO 動向で気づいた点（楽天検索順位・特集露出・メルマガ反応）を記録すると、来月以降の比較材料になる。`);
  sections.push({
    eyebrow: "IV",
    heading: "ネクストアクション",
    paragraphs: actionParas,
  });

  return { tone, headline, sections };
}
