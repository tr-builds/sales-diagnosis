import { getDb } from "../db";

export type ProductCompare = {
  product_id: number;
  product_code: string;
  name: string;
  category: string | null;
  thisYear: ProductMetric;
  lastYear: ProductMetric;
  delta: ProductDelta;
};

export type ProductMetric = {
  sales: number;
  access: number;
  cvr: number;       // 0-1
  avg_price: number;
  orders: number;
  review_count: number | null;
  review_score: number | null;
};

export type ProductDelta = {
  sales: number;                  // 売上差分（マイナス＝下落）
  accessEffect: number;           // アクセス変化による売上影響額
  cvrEffect: number;
  priceEffect: number;
};

const emptyMetric: ProductMetric = {
  sales: 0,
  access: 0,
  cvr: 0,
  avg_price: 0,
  orders: 0,
  review_count: null,
  review_score: null,
};

function decompose(cur: ProductMetric, prev: ProductMetric): ProductDelta {
  const accessEffect = (cur.access - prev.access) * prev.cvr * prev.avg_price;
  const cvrEffect = cur.access * (cur.cvr - prev.cvr) * prev.avg_price;
  const priceEffect = cur.access * cur.cvr * (cur.avg_price - prev.avg_price);
  return {
    sales: cur.sales - prev.sales,
    accessEffect: Math.round(accessEffect),
    cvrEffect: Math.round(cvrEffect),
    priceEffect: Math.round(priceEffect),
  };
}

function rowToMetric(row: Record<string, number | null>): ProductMetric {
  const cvr = (row.cvr ?? 0) / 100;
  const access = Number(row.access ?? 0);
  const sales = Number(row.sales ?? 0);
  const orders = Number(row.orders ?? 0) || Math.round(access * cvr);
  const avgPrice = orders > 0 ? Math.round(sales / orders) : 0;
  return {
    sales,
    access,
    cvr,
    avg_price: avgPrice,
    orders,
    review_count: row.review_count == null ? null : Number(row.review_count),
    review_score: row.review_score == null ? null : Number(row.review_score),
  };
}

export function getProductCompares(storeId: number, yearMonth: string): ProductCompare[] {
  const db = getDb();
  const [y, m] = yearMonth.split("-").map(Number);
  const lastYM = `${y - 1}-${String(m).padStart(2, "0")}`;

  const rows = db
    .prepare(
      `SELECT
         p.id AS product_id, p.product_code, p.name, p.category,
         cur.sales AS cur_sales, cur.access AS cur_access, cur.cvr AS cur_cvr,
         cur.orders AS cur_orders, cur.review_count AS cur_review_count, cur.review_score AS cur_review_score,
         prev.sales AS prev_sales, prev.access AS prev_access, prev.cvr AS prev_cvr,
         prev.orders AS prev_orders, prev.review_count AS prev_review_count, prev.review_score AS prev_review_score
       FROM products p
       LEFT JOIN monthly_product cur ON cur.product_id = p.id AND cur.year_month = ?
       LEFT JOIN monthly_product prev ON prev.product_id = p.id AND prev.year_month = ?
       WHERE p.store_id = ?
         AND (cur.sales IS NOT NULL OR prev.sales IS NOT NULL)`,
    )
    .all(yearMonth, lastYM, storeId) as Array<Record<string, number | null | string>>;

  return rows.map((r) => {
    const cur = rowToMetric({
      sales: r.cur_sales as number | null,
      access: r.cur_access as number | null,
      cvr: r.cur_cvr as number | null,
      orders: r.cur_orders as number | null,
      review_count: r.cur_review_count as number | null,
      review_score: r.cur_review_score as number | null,
    });
    const prev = rowToMetric({
      sales: r.prev_sales as number | null,
      access: r.prev_access as number | null,
      cvr: r.prev_cvr as number | null,
      orders: r.prev_orders as number | null,
      review_count: r.prev_review_count as number | null,
      review_score: r.prev_review_score as number | null,
    });
    const safePrev = prev.sales === 0 && prev.access === 0 ? emptyMetric : prev;
    return {
      product_id: Number(r.product_id),
      product_code: String(r.product_code),
      name: String(r.name ?? ""),
      category: r.category == null ? null : String(r.category),
      thisYear: cur,
      lastYear: safePrev,
      delta: decompose(cur, safePrev),
    };
  });
}

/**
 * 下落寄与TOPリスト：寄与累計が targetCoverage（例 0.8）に達するまで返す
 */
export function getDeclineTopList(
  storeId: number,
  yearMonth: string,
  targetCoverage: number = 0.8,
  maxItems: number = 20,
): { items: ProductCompare[]; totalDecline: number } {
  const all = getProductCompares(storeId, yearMonth);
  const declining = all.filter((p) => p.delta.sales < 0).sort((a, b) => a.delta.sales - b.delta.sales);
  const totalDecline = declining.reduce((s, p) => s + p.delta.sales, 0);
  if (totalDecline === 0) return { items: [], totalDecline: 0 };
  const out: ProductCompare[] = [];
  let cum = 0;
  for (const item of declining) {
    out.push(item);
    cum += item.delta.sales;
    if (out.length >= maxItems) break;
    if (Math.abs(cum / totalDecline) >= targetCoverage) break;
  }
  return { items: out, totalDecline };
}

/**
 * 上昇寄与TOPリスト：昨対で売上が増えた商品を上位から N 件返す。
 * getDeclineTopList の対称版。
 */
export function getGrowthTopList(
  storeId: number,
  yearMonth: string,
  maxItems: number = 10,
): { items: ProductCompare[]; totalGrowth: number } {
  const all = getProductCompares(storeId, yearMonth);
  const growing = all.filter((p) => p.delta.sales > 0).sort((a, b) => b.delta.sales - a.delta.sales);
  const totalGrowth = growing.reduce((s, p) => s + p.delta.sales, 0);
  return { items: growing.slice(0, maxItems), totalGrowth };
}

export function getProductByCode(
  storeId: number,
  productCode: string,
  yearMonth: string,
): ProductCompare | null {
  const all = getProductCompares(storeId, yearMonth);
  return all.find((p) => p.product_code === productCode) ?? null;
}

/**
 * 商品群レベルの AI 解説（ページ最上部の 00 サマリー用）。
 * bullets[] と report（sections）の両方を返す。新規実装は report を使う。
 */
export function buildProductsSummary(
  storeId: number,
  yearMonth: string,
  stoppedCount: number = 0,
): {
  tone: "info" | "warning" | "alert" | "good";
  headline: string;
  bullets: string[];
  report: import("./reportTypes").AiReport;
} {
  const all = getProductCompares(storeId, yearMonth);
  const growing = all.filter((p) => p.delta.sales > 0).sort((a, b) => b.delta.sales - a.delta.sales);
  const declining = all.filter((p) => p.delta.sales < 0).sort((a, b) => a.delta.sales - b.delta.sales);
  const totalGrowth = growing.reduce((s, p) => s + p.delta.sales, 0);
  const totalDecline = declining.reduce((s, p) => s + p.delta.sales, 0); // 負値
  const netDelta = totalGrowth + totalDecline;

  // 主因（下落商品の effect 合計）
  const sumAccess = declining.reduce((s, p) => s + p.delta.accessEffect, 0);
  const sumCvr = declining.reduce((s, p) => s + p.delta.cvrEffect, 0);
  const sumPrice = declining.reduce((s, p) => s + p.delta.priceEffect, 0);
  const drivers = [
    { key: "access" as const, label: "アクセス減", value: Math.abs(sumAccess) },
    { key: "cvr" as const, label: "CVR悪化", value: Math.abs(sumCvr) },
    { key: "price" as const, label: "客単価低下", value: Math.abs(sumPrice) },
  ].sort((a, b) => b.value - a.value);
  const topDriver = drivers[0];

  // tone
  const tone: "good" | "warning" | "alert" | "info" =
    netDelta >= 0 && totalGrowth > Math.abs(totalDecline) * 1.5 ? "good"
    : netDelta <= 0 && Math.abs(totalDecline) > totalGrowth * 1.5 ? "alert"
    : Math.abs(netDelta) < totalGrowth * 0.3 ? "warning"
    : "info";

  const sign = netDelta >= 0 ? "+" : "▲";
  const formatYenInline = (v: number) => Math.round(v).toLocaleString("ja-JP");
  const headline = `商品群の昨対売上は **${sign}${formatYenInline(Math.abs(netDelta))}円**。上昇 **+${formatYenInline(totalGrowth)}円**（${growing.length}商品）／ 下落 **▲${formatYenInline(Math.abs(totalDecline))}円**（${declining.length}商品）。`;

  const bullets: string[] = [];

  // 良かった点
  if (growing.length > 0) {
    const top3 = growing.slice(0, 3).map((p) => `${(p.name || p.product_code).slice(0, 20)}（+${formatYenInline(p.delta.sales)}円）`).join(" / ");
    bullets.push(`**良かった点**：上昇トップは ${top3}。上位3商品で全上昇額の **${Math.round(growing.slice(0, 3).reduce((s, p) => s + p.delta.sales, 0) / Math.max(1, totalGrowth) * 100)}%** を占める。`);
  }

  // 悪かった点
  if (declining.length > 0) {
    const top3 = declining.slice(0, 3).map((p) => `${(p.name || p.product_code).slice(0, 20)}（▲${formatYenInline(Math.abs(p.delta.sales))}円）`).join(" / ");
    bullets.push(`**悪かった点**：下落トップは ${top3}。上位3商品で全下落額の **${Math.round(declining.slice(0, 3).reduce((s, p) => s + Math.abs(p.delta.sales), 0) / Math.max(1, Math.abs(totalDecline)) * 100)}%** を占める。`);
  }

  // 販売停止アラート（最優先）
  if (stoppedCount > 0) {
    bullets.push(`⚠️ **要対応**：主力商品のうち **${stoppedCount}商品** でアクセスが完全にゼロ（販売停止/在庫切れ疑い）。最上部の赤帯から即時に楽天店舗で確認推奨。`);
  }

  // 原因示唆
  if (declining.length > 0 && topDriver.value > 0) {
    const causeMap = {
      access: "**下落の主因はアクセス減**（流入が減った）。楽天検索順位の確認、RPP/TDA の出稿強度見直し、CRMメルマガでの再訴求が有効。",
      cvr: "**下落の主因はCVR悪化**（来訪者が買わなくなった）。商品ページの訴求文・画像・レビュー量、価格・ポイント設計、競合商品との比較を確認。",
      price: "**下落の主因は客単価低下**（1件あたり単価が下がった）。値引き過多・低価格品への流入偏り。クロスセル・まとめ買いクーポンで AOV を引き上げる余地。",
    };
    bullets.push(causeMap[topDriver.key]);
  }

  // ネクストアクション
  if (declining.length > 0) {
    const actions: string[] = [];
    if (stoppedCount > 0) actions.push("① 販売停止/在庫切れ疑いの即時確認");
    actions.push(`${stoppedCount > 0 ? "②" : "①"} 下落 TOP10 のうち主力商品（売上の太い商品）から個別ドリルダウン`);
    if (topDriver.key === "access") actions.push(`${stoppedCount > 0 ? "③" : "②"} /seo で楽天検索順位確認候補リストを精査・/ads で出稿強度見直し`);
    else if (topDriver.key === "cvr") actions.push(`${stoppedCount > 0 ? "③" : "②"} 該当商品の楽天ページを開き、レビュー・サムネ・訴求文を点検`);
    else actions.push(`${stoppedCount > 0 ? "③" : "②"} 客単価が下がった商品のクーポン設計・送料無料ラインを見直し`);
    bullets.push(`**ネクストアクション**：${actions.join(" → ")}`);
  } else if (growing.length > 0) {
    bullets.push(`**ネクストアクション**：上昇商品（特に上位3商品）の成功要因（広告・販促・新規露出）を販促ログから抽出し、横展開できる商品を選定。`);
  }

  // === リポート形式（sections）===
  const fy = (v: number) => Math.round(v).toLocaleString("ja-JP");
  const top3Up = growing.slice(0, 3);
  const top3Dn = declining.slice(0, 3);
  const sections: import("./reportTypes").AiReport["sections"] = [];

  // I. 商品群サマリー
  sections.push({
    eyebrow: "I",
    heading: "商品群の全体サマリー",
    paragraphs: [
      `${yearMonth} の商品別 昨対集計：上昇商品 **${growing.length}件 / 合計 +${fy(totalGrowth)}円**、下落商品 **${declining.length}件 / 合計 ▲${fy(Math.abs(totalDecline))}円**、差し引き **${sign}${fy(Math.abs(netDelta))}円**。${
        netDelta >= 0 ? "上昇商品が下落をカバーし、商品ポートフォリオ全体としてはプラス着地。" : "下落が上昇を上回り、商品ポートフォリオ全体としてマイナス着地。"
      }`,
      `下落商品の売上寄与を要素分解すると、**アクセス減 ▲${fy(Math.abs(sumAccess))}円 / CVR悪化 ▲${fy(Math.abs(sumCvr))}円 / 客単価低下 ▲${fy(Math.abs(sumPrice))}円**。最大寄与要因は **${topDriver.label}**。`,
    ],
  });

  // II. 良かった商品
  if (top3Up.length > 0) {
    const lines = top3Up.map((p, i) => `**${i + 1}. ${(p.name || p.product_code).slice(0, 36)}**（${p.product_code}）：昨対 **+${fy(p.delta.sales)}円**。`);
    const pctTop3 = Math.round(top3Up.reduce((s, p) => s + p.delta.sales, 0) / Math.max(1, totalGrowth) * 100);
    sections.push({
      eyebrow: "II",
      heading: "良かった商品（上昇TOP3）",
      paragraphs: [
        `上昇額の大きい上位3商品で、全上昇額の **${pctTop3}%** を占める。`,
        ...lines,
        `これらの成功要因（広告・販促・新規露出・楽天検索順位）を販促ログから抽出し、**他商品への横展開** と **広告投資の拡大** を検討する価値あり。`,
      ],
    });
  }

  // III. 悪かった商品
  if (top3Dn.length > 0) {
    const lines = top3Dn.map((p, i) => `**${i + 1}. ${(p.name || p.product_code).slice(0, 36)}**（${p.product_code}）：昨対 **▲${fy(Math.abs(p.delta.sales))}円**。`);
    const pctTop3 = Math.round(top3Dn.reduce((s, p) => s + Math.abs(p.delta.sales), 0) / Math.max(1, Math.abs(totalDecline)) * 100);
    sections.push({
      eyebrow: "III",
      heading: "悪かった商品（下落TOP3）",
      paragraphs: [
        `下落額の大きい上位3商品で、全下落額の **${pctTop3}%** を占める。この少数の改善が全体に効くという意味で、対策の優先度は高い。`,
        ...lines,
      ],
    });
  }

  // IV. 販売停止アラート
  if (stoppedCount > 0) {
    sections.push({
      eyebrow: "IV",
      heading: "⚠️ 販売停止/在庫切れ疑い（最優先対応）",
      paragraphs: [
        `主力商品のうち **${stoppedCount}商品** でアクセスが完全にゼロを記録している。これは販売停止・在庫切れ・商品ページ非公開 のいずれかが原因。**売上の取りこぼしを毎日発生させている状態**で、放置すると検索順位の低下も招く。`,
        `ページ最上部の赤帯（販売停止/在庫切れ疑い）から **楽天店舗の該当ページを即時確認**し、在庫補充 or 公開状態を復旧すること。再開後も検索順位の回復には数日〜数週間かかるため、対応が遅れるほど機会損失は累積する。`,
      ],
    });
  }

  // V. 下落の原因仮説
  if (declining.length > 0 && topDriver.value > 0) {
    const causeText = {
      access: `下落の主因は **アクセス減**（売上寄与 ▲${fy(topDriver.value)}円）。「来店者が減った」状態で、楽天検索順位の低下・RPP/TDA 出稿強度の不足・CRMメルマガでの訴求頻度低下・競合参入による相対露出減 のいずれかが背景にある。`,
      cvr: `下落の主因は **CVR悪化**（売上寄与 ▲${fy(topDriver.value)}円）。「来店者は来ているが買わない」状態で、商品ページの訴求文・サムネ画像・レビュー件数の不足・価格/ポイント設計の競争力低下・在庫切れによる「在庫なし」表示 のいずれかが背景にある。`,
      price: `下落の主因は **客単価低下**（売上寄与 ▲${fy(topDriver.value)}円）。「買われているが1件あたり単価が下がった」状態で、値引き過多・低価格品への流入偏り・まとめ買い訴求の弱体化・送料無料ライン到達率の低下 のいずれかが背景にある。`,
    }[topDriver.key];
    sections.push({
      eyebrow: "V",
      heading: "下落の原因仮説（最大寄与要因）",
      paragraphs: [causeText],
    });
  }

  // VI. ネクストアクション
  const actionParas: string[] = [];
  if (stoppedCount > 0) actionParas.push(`**① 販売停止/在庫切れ疑いの即時確認**（${stoppedCount}商品）— 楽天店舗ページを開き、在庫補充 or 公開状態を復旧。最優先・本日中。`);
  if (declining.length > 0) {
    actionParas.push(`**${stoppedCount > 0 ? "② " : "① "}下落 TOP10 のうち主力商品（売上の太い商品）から個別ドリルダウン** — 各商品の詳細ページで原因要素（アクセス/CVR/客単価のどれが落ちたか）を確認し、具体的な打ち手を選定。`);
    if (topDriver.key === "access") {
      actionParas.push(`**${stoppedCount > 0 ? "③ " : "② "}アクセス減対策**：/seo で「楽天検索順位の確認が必要な商品」リストを精査し、検索順位が落ちた商品の SEO 対策（タイトル KW 見直し）を実施。同時に /ads で出稿強度（上限 CPC・KW）を見直し。`);
    } else if (topDriver.key === "cvr") {
      actionParas.push(`**${stoppedCount > 0 ? "③ " : "② "}CVR改善対策**：該当商品の楽天ページを実際に開き、訴求文・サムネ・レビュー件数・★平均・価格表示・在庫表示 をチェック。レビューが少ない商品は購入後フォロー（レビュー依頼メール）を強化。`);
    } else {
      actionParas.push(`**${stoppedCount > 0 ? "③ " : "② "}客単価対策**：客単価が落ちた商品のクーポン設計を見直し（割引率を抑える）、送料無料ラインを ¥3,500 → ¥4,500 等に引き上げ、まとめ買い特典を追加して AOV を引き上げる。`);
    }
  } else if (growing.length > 0) {
    actionParas.push(`**全商品が安定 or 上昇**。上昇 TOP3 商品の成功要因を分析し、横展開できる商品を選定。広告投資の拡大も検討。`);
  }
  if (actionParas.length > 0) {
    sections.push({
      eyebrow: "VI",
      heading: "ネクストアクション（優先順位付き）",
      paragraphs: actionParas,
    });
  }

  return { tone, headline, bullets, report: { tone, headline, sections } };
}
