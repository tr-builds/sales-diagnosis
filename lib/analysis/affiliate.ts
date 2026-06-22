import { getDb } from "@/lib/db";
import {
  getAffiliateOverallCompare,
  getAffiliateProductCompares,
  type AffiliateProductCompare,
} from "@/lib/analysis/channels";
import type { DailyPoint } from "@/lib/analysis/trend";
import { sanitizeProductName } from "@/lib/utils";

/**
 * affiliate 専用の補助ロジック。
 * 既存の channels.ts は編集せず、ここに affiliate ページ向けの
 * 日次系列・手数料・AI コメントをまとめる。
 */

function lastYM(yearMonth: string): string {
  const [y, m] = yearMonth.split("-").map(Number);
  return `${y - 1}-${String(m).padStart(2, "0")}`;
}

export type AffiliateDailyPoint = {
  date: string; // YYYY-MM-DD
  day: number; // 日（1-31）
  sales: number;
  orders: number;
  commission: number;
};

/**
 * 指定月のアフィリエイト日次系列（全商品合算）。
 * サブタイトルで謳う「日次トレンド」を実データで描画するための関数。
 */
export function getAffiliateDailySeries(storeId: number, yearMonth: string): AffiliateDailyPoint[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT date,
              COALESCE(SUM(sales),0)      AS sales,
              COALESCE(SUM(orders),0)     AS orders,
              COALESCE(SUM(commission),0) AS commission
       FROM affiliate_daily
       WHERE store_id = ? AND substr(date,1,7) = ?
       GROUP BY date
       ORDER BY date`,
    )
    .all(storeId, yearMonth) as Array<{ date: string; sales: number; orders: number; commission: number }>;

  return rows.map((r) => ({
    date: r.date,
    day: Number(r.date.slice(-2)),
    sales: r.sales,
    orders: r.orders,
    commission: r.commission,
  }));
}

/**
 * 指定月のアフィリエイト日次売上の「今期 vs 昨年同月」トレンド。
 * ダッシュボードの TrendChart にそのまま渡せる DailyPoint[] 形式で返す。
 * （同じ折れ線・同じトーンで表現を統一するため）
 */
export function getAffiliateDailyTrend(storeId: number, yearMonth: string): DailyPoint[] {
  const db = getDb();
  const last = lastYM(yearMonth);
  const [y, m] = yearMonth.split("-").map(Number);
  const lastDay = new Date(y, m, 0).getDate();

  const fetchByDay = (ym: string) => {
    const rows = db
      .prepare(
        `SELECT date, COALESCE(SUM(sales),0) AS sales
         FROM affiliate_daily
         WHERE store_id = ? AND substr(date,1,7) = ?
         GROUP BY date`,
      )
      .all(storeId, ym) as Array<{ date: string; sales: number }>;
    const map = new Map<number, number>();
    for (const r of rows) map.set(Number(r.date.slice(8, 10)), r.sales);
    return map;
  };

  const cur = fetchByDay(yearMonth);
  const prev = fetchByDay(last);

  const points: DailyPoint[] = [];
  for (let d = 1; d <= lastDay; d++) {
    const date = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    points.push({
      date,
      thisYear: cur.get(d) ?? 0,
      lastYear: prev.get(d) ?? 0,
    });
  }
  return points;
}

/** アフィリエイト日次系列で「最後にデータがある日付」（未集計帯のグレーアウト用）。 */
export function getAffiliateLatestDate(storeId: number, yearMonth: string): string | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT MAX(date) AS d FROM affiliate_daily WHERE store_id = ? AND substr(date,1,7) = ?`,
    )
    .get(storeId, yearMonth) as { d: string | null };
  return row?.d ?? null;
}

/** 商品コード → 商品名 のマップ（テーブルで管理番号の隣に商品名を出すため）。 */
export function getProductNameMap(storeId: number): Map<string, string> {
  const db = getDb();
  const rows = db
    .prepare(`SELECT product_code, name FROM products WHERE store_id = ?`)
    .all(storeId) as Array<{ product_code: string | null; name: string | null }>;
  const map = new Map<string, string>();
  for (const r of rows) {
    if (r.product_code) map.set(r.product_code, r.name ?? "");
  }
  return map;
}

/** 指定月の手数料合計と、商品コード別の手数料マップ。 */
export function getAffiliateCommission(
  storeId: number,
  yearMonth: string,
): { total: number; byCode: Map<string, number> } {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT product_code, COALESCE(SUM(commission),0) AS commission
       FROM affiliate_daily
       WHERE store_id = ? AND substr(date,1,7) = ?
       GROUP BY product_code`,
    )
    .all(storeId, yearMonth) as Array<{ product_code: string; commission: number }>;

  const byCode = new Map<string, number>();
  let total = 0;
  for (const r of rows) {
    byCode.set(r.product_code, r.commission);
    total += r.commission;
  }
  return { total, byCode };
}

export type AffiliateInsight = {
  tone: "info" | "warning" | "alert" | "good";
  headline: string;
  bullets: string[];
  report: import("./reportTypes").AiReport;
};

/**
 * 月次集計・商品別・手数料から AI コメントを組み立てる。
 * 「数字を読む」だけでなく「なぜ／次アクション」まで踏み込む設計原則に沿う。
 */
export function buildAffiliateInsight(
  storeId: number,
  yearMonth: string,
  products: AffiliateProductCompare[],
  commissionTotal: number,
): AffiliateInsight | null {
  const overall = getAffiliateOverallCompare(storeId, yearMonth);
  if (overall.thisYear.sales === 0 && overall.lastYear.sales === 0) return null;

  const yoy = overall.yoy.sales;
  const spikes = products.filter((p) => p.maxDailySales > 0 && p.maxDailySales > p.thisYearSales * 0.5);
  const top = products[0];
  const topShare =
    top && overall.thisYear.sales > 0 ? top.thisYearSales / overall.thisYear.sales : 0;
  const commissionRate =
    overall.thisYear.sales > 0 ? commissionTotal / overall.thisYear.sales : 0;

  // トーンと総括の決定
  let tone: AffiliateInsight["tone"] = "info";
  let headline: string;
  if (yoy == null) {
    tone = "info";
    headline = `アフィリエイト売上は **${overall.thisYear.sales.toLocaleString("ja-JP")}円**（前年同月の実績なし）。`;
  } else if (yoy <= -0.2) {
    tone = "alert";
    headline = `アフィリエイト売上が昨対 **▲${Math.abs(yoy * 100).toFixed(0)}%** と大きく減少。経由流入の見直しが必要です。`;
  } else if (yoy < 0) {
    tone = "warning";
    headline = `アフィリエイト売上は昨対 **▲${Math.abs(yoy * 100).toFixed(0)}%** と微減。`;
  } else if (yoy >= 0.2) {
    tone = "good";
    headline = `アフィリエイト売上が昨対 **+${(yoy * 100).toFixed(0)}%** と好調。伸びている経路を維持しましょう。`;
  } else {
    tone = "info";
    headline = `アフィリエイト売上は昨対 **+${(yoy * 100).toFixed(0)}%** で横ばい圏。`;
  }

  const bullets: string[] = [];
  if (top && topShare >= 0.3) {
    bullets.push(
      `売上の **${(topShare * 100).toFixed(0)}%** を「${sanitizeProductName(top.name) || top.product_code}」が占める依存状態。この1商品の変動が全体を左右します。`,
    );
  }
  if (spikes.length > 0) {
    const names = spikes
      .slice(0, 2)
      .map((p) => sanitizeProductName(p.name) || p.product_code)
      .join("・");
    bullets.push(
      `**${spikes.length}商品**で単日が月合計の50%超（バズ可能性）：${names}。SNS等の単発流入の可能性。継続性の確認を。`,
    );
  }
  if (commissionTotal > 0) {
    bullets.push(
      `支払手数料は **${commissionTotal.toLocaleString("ja-JP")}円**（売上比 ${(commissionRate * 100).toFixed(1)}%）。実質の獲得効率として把握しておく。`,
    );
  }
  if (bullets.length === 0) {
    bullets.push("特筆すべき集中・急上昇は検出されませんでした。");
  }

  // === リポート形式（sections）===
  const fy = (v: number) => Math.round(v).toLocaleString("ja-JP");
  const sortedByYoy = [...products].filter((p) => p.lastYearSales > 0).sort((a, b) => {
    const ay = a.lastYearSales > 0 ? (a.thisYearSales - a.lastYearSales) / a.lastYearSales : 0;
    const by = b.lastYearSales > 0 ? (b.thisYearSales - b.lastYearSales) / b.lastYearSales : 0;
    return by - ay;
  });
  const winners = sortedByYoy.filter((p) => p.thisYearSales > 0 && (p.thisYearSales - p.lastYearSales) / Math.max(1, p.lastYearSales) >= 0.5).slice(0, 3);
  const losers = sortedByYoy.filter((p) => p.thisYearSales > 0 || p.lastYearSales > 0).reverse().filter((p) => p.lastYearSales > 0 && (p.thisYearSales - p.lastYearSales) / p.lastYearSales <= -0.3).slice(0, 3);

  const sections: import("./reportTypes").AiReport["sections"] = [];

  // I. 全体トレンド
  sections.push({
    eyebrow: "I",
    heading: "アフィリエイト 全体トレンド",
    paragraphs: [
      `${yearMonth} のアフィリエイト経由売上は **¥${fy(overall.thisYear.sales)}**（昨年 ¥${fy(overall.lastYear.sales)}、昨対 ${yoy != null ? (yoy >= 0 ? "+" : "▲") + Math.abs(yoy * 100).toFixed(1) + "%" : "—"}）。対象商品数 ${overall.thisYear.uniqueProducts}件、支払手数料 **¥${fy(commissionTotal)}**（売上比 ${(commissionRate * 100).toFixed(1)}%）。`,
      yoy != null && yoy <= -0.2
        ? `**昨対▲20%超の大幅減少**。継続的なインフルエンサー紹介の終了、楽天 ROOM 露出の減少、紹介URLの陳腐化 のいずれかが原因の可能性。即時に流入経路の棚卸しが必要。`
        : yoy != null && yoy >= 0.2
          ? `**昨対+20%超の好調**。何らかの紹介露出が当たっているため、その経路を特定して維持・拡大する価値あり。`
          : `アフィリエイトは概ね横ばい。突発的な単月変動（バズ等）の影響を見極めつつ運用継続。`,
    ],
  });

  // II. 売上集中度
  if (top && topShare >= 0.3) {
    sections.push({
      eyebrow: "II",
      heading: "売上集中度（依存リスク）",
      paragraphs: [
        `アフィリ売上の **${(topShare * 100).toFixed(0)}%** を **${sanitizeProductName(top.name) || top.product_code}** 1商品が占めている依存状態。この1商品の変動（紹介終了・在庫切れ・販促終了）が全体を一気に揺さぶる構造。`,
        `**リスク分散の打ち手**：他商品（特に手数料率を一段上げた商品）への紹介トラフィック誘導、複数商品をまとめた特集ページの作成、楽天ROOMでのカテゴリ全体露出強化を検討。`,
      ],
    });
  }

  // III. バズ検知
  if (spikes.length > 0) {
    const names = spikes.slice(0, 3).map((p) => `**${sanitizeProductName(p.name) || p.product_code}**（月内最大日売上 ¥${fy(p.maxDailySales)}）`).join(" / ");
    sections.push({
      eyebrow: "III",
      heading: "急上昇日（バズ可能性）の検知",
      paragraphs: [
        `単日が月合計の50%超 を記録した商品が **${spikes.length}件** 検出された：${names}。SNS等での単発露出の可能性が高く、継続性は要観察。`,
        `**対応**：該当商品の楽天検索順位とレビュー件数を即時確認。露出が続いていれば在庫切れ警戒、終わっていれば「次の打ち手」（追加レビュー獲得・関連商品クロスセル）を仕込んでおく。`,
      ],
    });
  }

  // IV. 勝ち筋・要対策商品
  if (winners.length > 0 || losers.length > 0) {
    const paras: string[] = [];
    if (winners.length > 0) {
      paras.push(`**勝ち筋商品（昨対+50%以上）**：${winners.map((p) => `${sanitizeProductName(p.name) || p.product_code}（+${(((p.thisYearSales - p.lastYearSales) / Math.max(1, p.lastYearSales)) * 100).toFixed(0)}%）`).join(" / ")}。何が効いているか、紹介経路を特定し維持。`);
    }
    if (losers.length > 0) {
      paras.push(`**要対策商品（昨対▲30%以下）**：${losers.map((p) => `${sanitizeProductName(p.name) || p.product_code}（${(((p.thisYearSales - p.lastYearSales) / p.lastYearSales) * 100).toFixed(0)}%）`).join(" / ")}。紹介経路の喪失、または商品ページ自体の競争力低下が疑われる。手数料率引き上げ or 紹介露出強化を検討。`);
    }
    sections.push({
      eyebrow: "IV",
      heading: "勝ち筋商品・要対策商品",
      paragraphs: paras,
    });
  }

  // V. ネクストアクション
  const actionParas: string[] = [];
  if (yoy != null && yoy <= -0.2) {
    actionParas.push(`**最優先**：流入経路の棚卸し — 楽天 ROOM・SNS紹介・ブログ紹介 のうち、どこからの流入が減ったかを特定。アフィリ管理画面で経由パートナーを確認。`);
  }
  if (topShare >= 0.3) {
    actionParas.push(`**分散戦略**：依存商品（${sanitizeProductName(top.name).slice(0, 20)}）以外への紹介トラフィック誘導。手数料率を見直して魅力的な紹介先を増やす。`);
  }
  if (commissionRate > 0.05) {
    actionParas.push(`**手数料効率**：売上比 ${(commissionRate * 100).toFixed(1)}% は標準域。これ以上上がる場合は紹介経路の質を見直す。`);
  }
  if (actionParas.length === 0) {
    actionParas.push(`現状は安定運用中。次月以降も売上・手数料率の昨対モニタリングを継続。`);
  }
  sections.push({
    eyebrow: "V",
    heading: "ネクストアクション",
    paragraphs: actionParas,
  });

  return { tone, headline, bullets, report: { tone, headline, sections } };
}
