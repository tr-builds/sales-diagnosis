/**
 * 広告分析の AI レポート（リポート形式：セクション + 段落）。
 * 結論 → 全体トレンド → ROAS区分分析 → 成長領域 → 要対策領域 → 商品別アクション → 全体ネクスト の構成。
 * 純粋関数（DB アクセスなし）— pages から呼び出し。
 */
import type { RppItemCompare, RppPeriodTotals } from "./ads";
import type { AiReport, Tone } from "./reportTypes";

// 後方互換のため type alias を維持
export type AdsReportSection = AiReport["sections"][number];
export type AdsSummary = AiReport;

function fy(v: number): string {
  return Math.round(v).toLocaleString("ja-JP");
}

function shortName(name: string | undefined, code: string): string {
  const n = (name ?? "").replace(/^【[^】]+】\s*/, "").trim();
  return n ? n.slice(0, 28) + (n.length > 28 ? "…" : "") : code;
}

function signedYoy(yoy: number | null): string {
  if (yoy == null) return "—";
  const sign = yoy >= 0 ? "+" : "▲";
  return `${sign}${Math.abs(yoy * 100).toFixed(1)}%`;
}

export function buildAdsSummary(
  totals: RppPeriodTotals,
  prevTotals: RppPeriodTotals,
  items: RppItemCompare[],
  targetYM: string,
): AdsSummary {
  const totalYoyRoas = prevTotals.roas > 0 ? (totals.roas - prevTotals.roas) / prevTotals.roas : null;
  const totalYoySales = prevTotals.sales > 0 ? (totals.sales - prevTotals.sales) / prevTotals.sales : null;
  const totalYoyCost = prevTotals.cost > 0 ? (totals.cost - prevTotals.cost) / prevTotals.cost : null;
  const totalYoyClicks = prevTotals.clicks > 0 ? (totals.clicks - prevTotals.clicks) / prevTotals.clicks : null;

  const tone: Tone =
    totals.roas < 150 ? "alert"
    : totals.roas < 200 ? "warning"
    : totals.roas >= 400 && (totalYoyRoas ?? 0) >= 0 ? "good"
    : "info";

  const headline = `${targetYM} の RPP 全体 ROAS は **${totals.roas.toFixed(0)}%**（昨年 ${prevTotals.roas.toFixed(0)}% / 昨対 ${signedYoy(totalYoyRoas)}）。${totals.roas >= 200 ? "目安200%は確保している。" : "**目安200%を下回っており、構造的な改善が必要。**"}`;

  // データ集計
  const valid = items.filter((it) => it.thisYear && it.thisYear.cost && it.thisYear.cost > 100);
  const expand = valid.filter((it) => (it.thisYear?.roas ?? 0) >= 600).sort((a, b) => (b.thisYear?.sales ?? 0) - (a.thisYear?.sales ?? 0));
  const keep = valid.filter((it) => (it.thisYear?.roas ?? 0) >= 200 && (it.thisYear?.roas ?? 0) < 600);
  const fix = valid.filter((it) => (it.thisYear?.roas ?? 0) >= 100 && (it.thisYear?.roas ?? 0) < 200).sort((a, b) => (b.thisYear?.cost ?? 0) - (a.thisYear?.cost ?? 0));
  const stop = valid.filter((it) => (it.thisYear?.roas ?? 0) < 100).sort((a, b) => (b.thisYear?.cost ?? 0) - (a.thisYear?.cost ?? 0));

  const winners = items
    .filter((it) => it.thisYear && it.lastYear && (it.yoySales ?? 0) >= 0.3 && (it.thisYear.roas ?? 0) >= 200)
    .sort((a, b) => (b.yoySales ?? 0) - (a.yoySales ?? 0))
    .slice(0, 3);
  const losers = items
    .filter((it) => it.thisYear && (it.thisYear.cost ?? 0) >= 5000 && (it.thisYear.roas ?? 0) < 150)
    .sort((a, b) => (a.thisYear?.roas ?? 0) - (b.thisYear?.roas ?? 0))
    .slice(0, 3);

  const sections: AiReport["sections"] = [];

  // I. 全体トレンド
  sections.push({
    eyebrow: "I",
    heading: "全体トレンド",
    paragraphs: [
      `${targetYM} の広告費は **${fy(totals.cost)}円**（昨対 ${signedYoy(totalYoyCost)}）、広告経由売上は **${fy(totals.sales)}円**（昨対 ${signedYoy(totalYoySales)}）。クリック数 **${fy(totals.clicks)}回**（昨対 ${signedYoy(totalYoyClicks)}）。`,
      `ROAS は ${totals.roas.toFixed(0)}% と、昨年同月の ${prevTotals.roas.toFixed(0)}% から ${signedYoy(totalYoyRoas)} 推移。${
        (totalYoyCost ?? 0) > 0.05 && (totalYoyRoas ?? 0) < 0
          ? "広告費は増加しているが ROAS は悪化しており、**投資効率が落ちている状態**。費用対効果の見直しが急務。"
          : (totalYoyRoas ?? 0) >= 0.05
            ? "ROAS が改善しており、広告投資の効率は前年より向上している。"
            : "ROAS は概ね横ばいで、大きな構造変化は見られない。"
      }`,
    ],
  });

  // II. ROAS 区分分析
  sections.push({
    eyebrow: "II",
    heading: "商品別 ROAS 区分の分布と評価",
    paragraphs: [
      `広告を出稿している計 ${valid.length} 商品を ROAS で 4 区分に分類すると、**拡大候補（ROAS≥600%）${expand.length}件**、**維持（200-600%）${keep.length}件**、**効率改善（100-200%）${fix.length}件**、**停止候補（<100%）${stop.length}件** の分布となった。`,
      `${
        expand.length >= fix.length + stop.length
          ? "拡大候補が多く、上位商品の余地がある。広告予算を拡大候補に積み増し、停止候補から外す再配分で全体 ROAS を底上げできる。"
          : fix.length + stop.length >= expand.length * 2
            ? "**効率改善・停止候補の合計が拡大候補を大きく上回り、構造的に効率の悪い状態**。停止候補の即時オフ + 効率改善商品の CPC 引き下げ + KW 別 ROAS 精査を最優先で実行すべき。"
            : "拡大候補と要改善が概ね均衡。優先度を付けて両方並行で対応する。"
      }`,
    ],
  });

  // III. 成長領域（良かった商品）
  if (winners.length > 0) {
    const winnerLines = winners.map((w) =>
      `**${shortName(w.name, w.product_code)}**（${w.product_code}）：売上 ${fy(w.thisYear!.sales ?? 0)}円（昨対 ${signedYoy(w.yoySales)}）、ROAS ${w.thisYear?.roas?.toFixed(0)}%、コスト ${fy(w.thisYear!.cost ?? 0)}円。`
    );
    sections.push({
      eyebrow: "III",
      heading: "成長領域（注力すべき勝ち筋商品）",
      paragraphs: [
        `昨対で売上が +30% 以上伸びている、かつ ROAS が目安 200% を超えている商品を「勝ち筋」と定義。該当商品は以下 ${winners.length} 件：`,
        ...winnerLines,
        `これらは広告投資の **拡大対象**。同種商品（カテゴリ・KW 群）への横展開、上限 CPC の引き上げによるクリック拡大、関連 KW の追加配信を検討する価値あり。なぜ勝ったか（販促・新規露出・楽天検索順位・季節）を販促ログから抽出して再現性を担保すること。`,
      ],
    });
  }

  // IV. 要対策領域（悪かった商品）
  if (losers.length > 0) {
    const loserLines = losers.map((l) =>
      `**${shortName(l.name, l.product_code)}**（${l.product_code}）：ROAS ${l.thisYear?.roas?.toFixed(0)}%、コスト ${fy(l.thisYear?.cost ?? 0)}円、売上 ${fy(l.thisYear?.sales ?? 0)}円。`
    );
    sections.push({
      eyebrow: "IV",
      heading: "要対策領域（コスト負担が大きい低 ROAS 商品）",
      paragraphs: [
        `広告費 ¥5,000 以上を投下しているが ROAS が目安 150% 未満の商品。広告費に対し売上が見合っておらず、**広告費が回収できていない損益分岐点割れ**の状態。`,
        ...loserLines,
        `原因仮説は ①CPC が高すぎてクリック単価で赤字、②キーワードと商品のマッチング不良で意図しない流入、③商品ページの訴求弱化で CVR が低下、④競合参入による相対順位の低下、のいずれか。次セクションの個別指示で具体的な対応方針を提示する。`,
      ],
    });
  }

  // V. 商品別 個別アクション指示
  const actions: string[] = [];

  if (expand.length > 0) {
    const targets = expand.slice(0, 3);
    actions.push(`**A. 拡大候補（${expand.length}件中 上位3件）— 上限 CPC を引き上げ、クリック数を増やして売上を拡大する**`);
    for (const it of targets) {
      const c = it.thisYear!;
      const realCpc = c.clicks && c.clicks > 0 ? Math.round((c.cost ?? 0) / c.clicks) : null;
      const bid = c.bid_price;
      const recBid = bid != null ? Math.round(bid * 1.2) : (realCpc ? realCpc + 5 : null);
      actions.push(`✅ ${shortName(it.name, it.product_code)}（${it.product_code}） — 現状 ROAS ${c.roas?.toFixed(0)}%、上限 CPC ${bid ?? "未設定"}円、実 CPC ${realCpc ?? "—"}円。**上限 CPC を ${recBid ?? "+5"}円程度（+20%）に引き上げ**、流入を拡大。投下コスト ${fy(c.cost ?? 0)}円 → 想定 ${fy((c.cost ?? 0) * 1.2)}円程度を許容、その分の売上増を狙う。`);
    }
  }

  if (fix.length > 0) {
    const targets = fix.slice(0, 3);
    actions.push(`**B. 効率改善対象（${fix.length}件中 上位3件）— 上限 CPC を引き下げ + KW 精査で ROAS を 200% 超に押し上げる**`);
    for (const it of targets) {
      const c = it.thisYear!;
      const realCpc = c.clicks && c.clicks > 0 ? Math.round((c.cost ?? 0) / c.clicks) : null;
      const bid = c.bid_price;
      const recBid = bid != null ? Math.round(bid * 0.8) : (realCpc ? Math.max(1, realCpc - 5) : null);
      actions.push(`⚠️ ${shortName(it.name, it.product_code)}（${it.product_code}） — 現状 ROAS ${c.roas?.toFixed(0)}%（目安未満）、上限 CPC ${bid ?? "未設定"}円、実 CPC ${realCpc ?? "—"}円。**上限 CPC を ${recBid ?? "-5"}円程度（-20%）に引き下げ**、加えて **キーワード別 ROAS レポートを確認し、ROAS 100% 未満の KW を停止**。意図しない流入を遮断し効率を上げる。`);
    }
  }

  if (stop.length > 0) {
    const targets = stop.slice(0, 3);
    actions.push(`**C. 停止候補（${stop.length}件中 上位3件）— 即時停止 or 上限 CPC を 1円に、商品ページ改善後に再開**`);
    for (const it of targets) {
      const c = it.thisYear!;
      actions.push(`🛑 ${shortName(it.name, it.product_code)}（${it.product_code}） — ROAS ${c.roas?.toFixed(0)}%、広告費 ${fy(c.cost ?? 0)}円に対し売上 ${fy(c.sales ?? 0)}円。**広告費を回収できていない状態**。一旦広告停止 or 上限 CPC を 1円まで引き下げ、商品ページの訴求文・サムネ・価格・レビューを抜本見直しした後に再開を検討。`);
    }
  }

  if (actions.length > 0) {
    sections.push({
      eyebrow: "V",
      heading: "商品別 個別アクション指示（CPC 推奨値・KW 最適化）",
      paragraphs: [
        `ROAS 区分別に、優先対応すべき商品の具体的なアクションを提示する。CPC の推奨値は「現状値の ±20%」を基本としつつ、商品の特性（カテゴリ・季節・客単価）により調整する。`,
        ...actions,
      ],
    });
  }

  // VI. 全体ネクストアクション
  const general: string[] = [];
  if (stop.length > 0) general.push(`**① 停止候補 ${stop.length}件 の即時オフ**（無駄な広告費の流出を止める。1日でも早いほど効果大）。`);
  if (fix.length > 0) general.push(`**② 効率改善 ${fix.length}件 の上限 CPC 引き下げ + KW 精査**（${expand.length > 0 ? "節約した予算は拡大候補へ" : "全体 ROAS の底上げ"}）。`);
  if (expand.length > 0) general.push(`**③ 拡大候補 ${expand.length}件 への予算再配分**（停止候補・効率改善で節約した予算を、拡大候補の上限 CPC 引き上げ + クリック拡大に充当）。`);
  if ((totalYoySales ?? 0) < -0.2) general.push(`**④ 広告売上が昨対▲20%超**：季節要因 / 競合参入 / 楽天検索順位低下 のいずれかを /seo・/products で並行確認。`);
  if (totals.roas < 200) general.push(`**緊急度：HIGH** — RPP 全体 ROAS が目安未満のため、上記①〜③を本日中に着手すること。`);

  if (general.length > 0) {
    sections.push({
      eyebrow: "VI",
      heading: "全体ネクストアクション（優先順位付き）",
      paragraphs: [
        `今期の広告分析を踏まえ、優先順位を明示した上で対応すべきアクションを以下に整理する。`,
        ...general,
      ],
    });
  }

  return { tone, headline, sections };
}
