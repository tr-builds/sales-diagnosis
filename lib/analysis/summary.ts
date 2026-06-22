/**
 * 当月データから「ECコンサルが横で解説してくれる」レベルの自動サマリーを生成する。
 *  - 数値の羅列ではなく「解釈」を出す
 *  - 原因 → 影響 → 優先度 → 次アクション の流れ
 *  - 「なぜそうなったか」の仮説まで踏み込む
 */
import type { OverallComparison, ContributionAnalysis } from "./overall";
import type { TrendData, ChannelCompare } from "./trend";
import type { ProductCompare } from "./products";
import { getDb } from "../db";
import { getMonthlyContext, contextOneLine } from "./contextLoader";
import { formatYenFull, formatPct, sanitizeProductName } from "../utils";

export type SummaryFinding = {
  type: "positive" | "negative" | "neutral" | "warning";
  text: string;
};

export type ActionItem = {
  priority: "high" | "medium" | "low";
  category: string;
  title: string;
  detail?: string;
  link?: { href: string; label: string };
};

export type AutoSummary = {
  status: "alert" | "warning" | "good";
  headline: string;
  diagnosis: string;
  findings: SummaryFinding[];
  actions: ActionItem[];
};

function yoyText(yoy: number | null): string {
  if (yoy == null) return "—";
  const sign = yoy >= 0 ? "+" : "▲";
  return `${sign}${Math.abs(yoy * 100).toFixed(1)}%`;
}

function effectText(amount: number): string {
  const sign = amount >= 0 ? "+" : "▲";
  return `${sign}${formatYenFull(Math.abs(amount))}`;
}

function dominantFactor(p: ProductCompare): { key: "アクセス" | "CVR" | "客単価"; value: number } {
  const effects = [
    { key: "アクセス" as const, value: p.delta.accessEffect },
    { key: "CVR" as const, value: p.delta.cvrEffect },
    { key: "客単価" as const, value: p.delta.priceEffect },
  ];
  return effects.sort((a, b) => a.value - b.value)[0];
}

function getDetailedDeclining(storeId: number, yearMonth: string) {
  const db = getDb();
  const [y, m] = yearMonth.split("-").map(Number);
  const lastYM = `${y - 1}-${String(m).padStart(2, "0")}`;
  const rows = db
    .prepare(
      `SELECT
         p.id AS product_id, p.product_code, p.name,
         COALESCE(cur.sales, 0)  AS thisYearSales,
         COALESCE(prev.sales, 0) AS lastYearSales,
         COALESCE(cur.access, 0) AS thisYearAccess,
         COALESCE(prev.access, 0) AS lastYearAccess,
         COALESCE(cur.cvr, 0) AS thisYearCvr,
         COALESCE(prev.cvr, 0) AS lastYearCvr,
         COALESCE(cur.orders, 0) AS thisYearOrders,
         COALESCE(prev.orders, 0) AS lastYearOrders
       FROM products p
       LEFT JOIN monthly_product cur ON cur.product_id = p.id AND cur.year_month = ?
       LEFT JOIN monthly_product prev ON prev.product_id = p.id AND prev.year_month = ?
       WHERE p.store_id = ? AND (cur.sales IS NOT NULL OR prev.sales IS NOT NULL)`,
    )
    .all(yearMonth, lastYM, storeId) as Array<{
    product_id: number;
    product_code: string;
    name: string;
    thisYearSales: number;
    lastYearSales: number;
    thisYearAccess: number;
    lastYearAccess: number;
    thisYearCvr: number;
    lastYearCvr: number;
    thisYearOrders: number;
    lastYearOrders: number;
  }>;
  return rows
    .filter((r) => r.thisYearSales < r.lastYearSales)
    .map((r) => {
      const c0 = r.lastYearCvr / 100;
      const c1 = r.thisYearCvr / 100;
      const o1 = r.thisYearOrders || Math.round(r.thisYearAccess * c1);
      const o0 = r.lastYearOrders || Math.round(r.lastYearAccess * c0);
      const p0 = o0 > 0 ? Math.round(r.lastYearSales / o0) : 0;
      const p1 = o1 > 0 ? Math.round(r.thisYearSales / o1) : 0;
      const accessEffect = Math.round((r.thisYearAccess - r.lastYearAccess) * c0 * p0);
      const cvrEffect = Math.round(r.thisYearAccess * (c1 - c0) * p0);
      const priceEffect = Math.round(r.thisYearAccess * c1 * (p1 - p0));
      return {
        product_code: r.product_code,
        name: r.name,
        delta: r.thisYearSales - r.lastYearSales,
        accessEffect,
        cvrEffect,
        priceEffect,
      };
    })
    .sort((a, b) => a.delta - b.delta);
}

function getTopProblemKeywords(storeId: number, yearMonth: string) {
  const db = getDb();
  const [y, m] = yearMonth.split("-").map(Number);
  const start = `${y}-${String(m).padStart(2, "0")}-01`;
  const prevStart = `${y - 1}-${String(m).padStart(2, "0")}-01`;
  const rows = db
    .prepare(
      `SELECT a.keyword,
              COALESCE(a.sales,0)  AS curSales,
              COALESCE(a.roas,0)   AS curRoas,
              COALESCE(b.sales,0)  AS prevSales,
              COALESCE(b.roas,0)   AS prevRoas
       FROM rpp_keyword a
       LEFT JOIN rpp_keyword b ON b.store_id = a.store_id AND b.keyword = a.keyword AND b.period_start = ?
       WHERE a.store_id = ? AND a.period_start = ?`,
    )
    .all(prevStart, storeId, start) as Array<{
    keyword: string;
    curSales: number;
    curRoas: number;
    prevSales: number;
    prevRoas: number;
  }>;
  return rows
    .map((r) => ({
      kw: r.keyword,
      deltaSales: r.curSales - r.prevSales,
      deltaRoas: r.prevRoas > 0 ? r.curRoas - r.prevRoas : null,
    }))
    .filter((r) => r.deltaSales < 0)
    .sort((a, b) => a.deltaSales - b.deltaSales)
    .slice(0, 3);
}

export function generateSummary(
  storeId: number,
  yearMonth: string,
  overall: OverallComparison,
  contribution: ContributionAnalysis,
  trend: TrendData,
  channels: ChannelCompare[],
): AutoSummary {
  // 対象月の文脈（イベント・クーポン）
  const [y, m] = yearMonth.split("-").map(Number);
  const lastDayCtx = new Date(y, m, 0).getDate();
  const ctx = getMonthlyContext(
    `${y}-${String(m).padStart(2, "0")}-01`,
    `${y}-${String(m).padStart(2, "0")}-${String(lastDayCtx).padStart(2, "0")}`,
    storeId,
  );
  const ctxLine = contextOneLine(ctx);
  const yoySales = overall.yoy.sales;
  const salesUp = yoySales != null && yoySales >= 0;
  const yoySalesText = yoyText(yoySales);

  const effects = [
    { key: "アクセス" as const, value: overall.contribution.accessEffect, yoyKey: "access" as const },
    { key: "CVR" as const, value: overall.contribution.cvrEffect, yoyKey: "cvr" as const },
    { key: "客単価" as const, value: overall.contribution.priceEffect, yoyKey: "avg_price" as const },
  ];
  const sortedByAbs = [...effects].sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  const primary = sortedByAbs[0];
  const offsetter = effects.find(
    (e) => Math.sign(e.value) !== Math.sign(primary.value) && Math.abs(e.value) > Math.abs(primary.value) * 0.3,
  );

  const status: AutoSummary["status"] = salesUp ? "good" : Math.abs(yoySales ?? 0) > 0.1 ? "alert" : "warning";

  // === ヘッドライン（解釈ベース）===
  const direction = salesUp ? "好調" : "苦戦";
  const headlineCore = salesUp
    ? `売上は前年同期比 ${yoySalesText} と${direction}。`
    : `売上は前年同期比 ${yoySalesText} と${direction}しています。`;

  const driverText = offsetter
    ? `**${primary.key}の${primary.value >= 0 ? "改善" : "低下"}**（影響額 ${effectText(primary.value)}）が支配的ですが、 **${offsetter.key}が ${effectText(offsetter.value)} で相殺** しています。`
    : `**${primary.key}の${primary.value >= 0 ? "改善" : "低下"}** が単独で売上を ${effectText(primary.value)} 動かしています。`;

  const headline = headlineCore + driverText;

  // === 診断（コンサル感のある解説）===
  let diagnosis: string;
  if (contribution.judgment === "individual") {
    diagnosis = `下落の **${formatPct(contribution.topNContribution, 0)}** が上位${contribution.topN}商品に集中しています。これは「店舗全体の問題」ではなく「**特定の数商品で何かが起きている**」状態です。個別商品ドリルダウンで原因を特定するのが最短ルートです。`;
  } else if (contribution.judgment === "trend") {
    diagnosis = `下落寄与が分散しており（TOP${contribution.topN}でも ${formatPct(contribution.topNContribution, 0)} のみ）、 **店舗全体のトレンド変化** が背景にあります。広告全体・SEO・季節要因・競合動向を含む構造的な要因の可能性が高いです。`;
  } else {
    diagnosis = `下落は **特定商品と店舗全体の両方** で起きています（TOP${contribution.topN}で ${formatPct(contribution.topNContribution, 0)} カバー）。優先度は個別商品（短期効果が出やすい）、並行して全体トレンド（中長期対策）を見るのが効率的です。`;
  }

  // === Findings（解釈と仮説）===
  const findings: SummaryFinding[] = [];

  // 主要因の解釈
  const primaryYoy = overall.yoy[primary.yoyKey];
  findings.push({
    type: primary.value >= 0 ? "positive" : "negative",
    text: `**${primary.key}** が昨対 ${yoyText(primaryYoy)} と${primary.value >= 0 ? "向上" : "悪化"}。${
      primary.key === "アクセス"
        ? primary.value >= 0
          ? "広告投下強化・SEO上昇・イベント集客の効果が出ている可能性。"
          : "広告配信量の減少・検索順位低下・在庫切れによる露出減が疑われます。"
        : primary.key === "CVR"
          ? primary.value >= 0
            ? "商品ページの改善・レビュー蓄積・価格訴求が奏功している可能性。"
            : "価格上昇・レビュー悪化・サムネ変更・競合の安値参入などが疑われます。"
          : primary.value >= 0
            ? "高単価商品の販売増・セット販売の浸透・値引き縮小が要因の可能性。"
            : "値引きクーポンの強化・単価の低いバリエーション中心の売れ行きが疑われます。"
    }`,
  });

  // 相殺要素の解釈
  if (offsetter) {
    findings.push({
      type: offsetter.value >= 0 ? "positive" : "negative",
      text: `**${offsetter.key}** が ${effectText(offsetter.value)} ${offsetter.value >= 0 ? "押し上げ" : "押し下げ"}、主要因を${Math.abs(offsetter.value / primary.value) > 0.7 ? "ほぼ" : "部分的に"}相殺しています。${
        offsetter.value >= 0 && primary.value < 0
          ? "全体下落幅を抑えてくれている要素なので、 **この好調要因の継続性** を確認するのが重要です。"
          : "複合的に悪化しているため、構造的な見直しが必要かもしれません。"
      }`,
    });
  }

  // チャネル別判定
  const adCh = channels.find((c) => c.channel.key === "ad");
  const otherCh = channels.find((c) => c.channel.key === "other");
  const affCh = channels.find((c) => c.channel.key === "affiliate");
  const channelDiffs: Array<{ name: string; yoy: number; key: string }> = [];
  if (otherCh?.yoy.sales != null) channelDiffs.push({ name: "SEO・その他", yoy: otherCh.yoy.sales, key: "other" });
  if (adCh?.yoy.sales != null) channelDiffs.push({ name: "広告（RPP+TDA+CPA）", yoy: adCh.yoy.sales, key: "ad" });
  if (affCh?.yoy.sales != null) channelDiffs.push({ name: "アフィリエイト", yoy: affCh.yoy.sales, key: "affiliate" });
  channelDiffs.sort((a, b) => a.yoy - b.yoy);
  const worstChannel = channelDiffs[0] && channelDiffs[0].yoy < -0.03 ? channelDiffs[0] : null;
  const bestChannel = channelDiffs[channelDiffs.length - 1];

  if (worstChannel && bestChannel.yoy > 0) {
    findings.push({
      type: "negative",
      text: `チャネル別では **${worstChannel.name}** が ${yoyText(worstChannel.yoy)} と苦戦する一方、 **${bestChannel.name}** は ${yoyText(bestChannel.yoy)} と伸びています。${
        worstChannel.key === "ad"
          ? "広告依存の落ち込みなので、RPP の AI/KW 設定や上限CPC の見直しで改善余地あり。"
          : worstChannel.key === "other"
            ? "SEO・自然流入の低下は、検索順位・商品ページ・カテゴリ移動などの構造的要因。中長期対策が必要。"
            : "アフィリエイトの落ち込みは外部要因（インフルエンサー紹介終了など）の可能性が高く、コントロール困難。"
      }`,
    });
  } else if (worstChannel) {
    findings.push({
      type: "negative",
      text: `チャネル別では **${worstChannel.name}** が ${yoyText(worstChannel.yoy)} で最も悪化。${
        worstChannel.key === "ad"
          ? "広告経由の売上減は、即座に手を打てる領域です。"
          : "対策実行に時間がかかる領域なので、優先順位を意識して進めましょう。"
      }`,
    });
  } else if (channelDiffs.length > 0 && bestChannel.yoy > 0.05) {
    findings.push({
      type: "positive",
      text: `**${bestChannel.name}** が ${yoyText(bestChannel.yoy)} の伸び。この好調要因を他チャネルへ展開できないか検討する価値あり。`,
    });
  }

  // TOP3 下落商品の解釈
  const declining = getDetailedDeclining(storeId, yearMonth);
  const top3 = declining.slice(0, 3);
  if (top3.length > 0) {
    const items = top3.map((p) => {
      const dom = dominantFactor({
        delta: { sales: p.delta, accessEffect: p.accessEffect, cvrEffect: p.cvrEffect, priceEffect: p.priceEffect },
      } as ProductCompare);
      return `「${sanitizeProductName(p.name).slice(0, 22)}」(${effectText(p.delta)} · **${dom.key}**起因)`;
    });
    const factorGroups = top3.reduce<Record<string, number>>((acc, p) => {
      const dom = dominantFactor({
        delta: { sales: p.delta, accessEffect: p.accessEffect, cvrEffect: p.cvrEffect, priceEffect: p.priceEffect },
      } as ProductCompare);
      acc[dom.key] = (acc[dom.key] ?? 0) + 1;
      return acc;
    }, {});
    const majorFactor = Object.entries(factorGroups).sort((a, b) => b[1] - a[1])[0];
    const commonNote =
      majorFactor[1] >= 2
        ? ` ${majorFactor[1]}/${top3.length} 商品が **${majorFactor[0]}** 起因で共通しており、店舗全体に共通する要因（${majorFactor[0] === "アクセス" ? "広告停止・SEO順位低下・在庫切れ" : majorFactor[0] === "CVR" ? "価格変更・レビュー悪化・サムネ変更" : "値引き強化・低単価バリエーションへのシフト"}）が疑われます。`
        : "";
    findings.push({
      type: "negative",
      text: `**下落 TOP3 商品**：${items.join(" / ")}。${commonNote}`,
    });
  }

  // 在庫アラート
  if (trend.inventorySignals.length > 0) {
    findings.push({
      type: "warning",
      text: `**売上急減アラート** が ${trend.inventorySignals.length} 日検知（${trend.inventorySignals.slice(0, 3).map((s) => s.date.slice(5)).join("、")}${trend.inventorySignals.length > 3 ? " 他" : ""}）。アクセスと売上が同時急減 = 在庫切れ・販売停止が起きた可能性が極めて高いです。RMSの在庫履歴と販売停止フラグを最優先で確認してください。`,
    });
  }

  // 期間の文脈（イベント＆クーポン）
  if (ctxLine) {
    findings.push({
      type: "neutral",
      text: `**期間の背景**：${ctxLine}。${ctx.hasMarathon && primary.key === "客単価" && primary.value < 0 ? "客単価低下は **マラソン期のクーポン配布の影響** とも整合します。" : ""}${ctx.hasSuperSale ? "スーパーSALE期間中の販売動向に注意。" : ""}`,
    });
  }

  // === ネクストアクション（コンサル感） ===
  const actions: ActionItem[] = [];

  if (top3.length > 0) {
    const groupedFactor: Record<string, typeof top3> = { アクセス: [], CVR: [], 客単価: [] };
    top3.forEach((p) => {
      const dom = dominantFactor({
        delta: { sales: p.delta, accessEffect: p.accessEffect, cvrEffect: p.cvrEffect, priceEffect: p.priceEffect },
      } as ProductCompare);
      groupedFactor[dom.key].push(p);
    });
    const majorFactor = Object.entries(groupedFactor).sort((a, b) => b[1].length - a[1].length)[0];
    const items = top3.map((p) => sanitizeProductName(p.name).slice(0, 20) + "…").join(" / ");
    actions.push({
      priority: "high",
      category: "個別商品",
      title: `下落TOP3商品の **${majorFactor[0]}** を優先確認`,
      detail: `${items}。${top3.length}商品中${majorFactor[1].length}商品が ${majorFactor[0]} が主因。共通要因（${majorFactor[0] === "アクセス" ? "広告停止・SEO順位・在庫切れ" : majorFactor[0] === "CVR" ? "価格・レビュー・ページ品質" : "値引きクーポン・セット販売変更"}）を疑い、**まず1商品の詳細を開いてください**。`,
      link: { href: "/products", label: "個別商品分析へ" },
    });
  }

  if (worstChannel) {
    if (worstChannel.key === "ad") {
      const badKws = getTopProblemKeywords(storeId, yearMonth);
      if (badKws.length > 0) {
        const kwList = badKws.map((k) => `「${k.kw}」(${effectText(k.deltaSales)})`).join(" / ");
        actions.push({
          priority: "high",
          category: "広告",
          title: `RPPキーワード ${badKws.length}本を見直し`,
          detail: `売上下落上位KW：${kwList}。${badKws[0].deltaRoas != null && badKws[0].deltaRoas < 0 ? "ROAS悪化中、 **入札停止 or 上限CPC下げ** を検討。" : "出稿停止 or 訴求文の見直しを推奨。"}競合参入や検索意図のずれが起きている可能性。`,
          link: { href: "/ads", label: "広告詳細へ" },
        });
      } else {
        actions.push({
          priority: "high",
          category: "広告",
          title: "広告経由の売上が悪化。RPP内訳とCPC設定を確認",
          detail: `広告売上が昨対 ${yoyText(worstChannel.yoy)}。RPPのAI/KW分解を見て、悪化している商品やキーワードを特定。**上限CPCを上げすぎていないか** も要チェック（広告の費用対効果悪化の典型パターン）。`,
          link: { href: "/ads", label: "広告詳細へ" },
        });
      }
    } else if (worstChannel.key === "other") {
      actions.push({
        priority: "medium",
        category: "SEO・その他",
        title: "SEO（楽天検索）経由の流入が悪化",
        detail: `その他チャネル（SEO・CRM 含む）が昨対 ${yoyText(worstChannel.yoy)}。 **検索順位の確認**（楽天サーチで主要KW検索）と **商品ページのSEO対策** が必要。Phase2で流入KW分析を追加予定ですが、現状でも目視で順位確認は可能です。`,
      });
    } else if (worstChannel.key === "affiliate") {
      actions.push({
        priority: "medium",
        category: "アフィリ",
        title: "アフィリエイト売上が悪化",
        detail: `アフィリ売上が昨対 ${yoyText(worstChannel.yoy)}。 **特定インフルエンサー紹介の終了** や **楽天ROOM 内での露出変化** の可能性。コントロール困難な要素ですが、アフィリ商品リストで該当商品を特定できます。`,
        link: { href: "/affiliate", label: "アフィリ分析へ" },
      });
    }
  }

  if (trend.inventorySignals.length > 0) {
    actions.push({
      priority: "high",
      category: "在庫",
      title: `売上急減 ${trend.inventorySignals.length} 日分を在庫履歴と照合`,
      detail: `${trend.inventorySignals.slice(0, 3).map((s) => s.date.slice(5)).join("、")} に売上＋アクセスが同時急減。在庫切れ or 販売停止の可能性が極めて高いです。 **RMSの在庫履歴と販売停止設定** を即時確認し、復旧していなければ補充手配を。`,
    });
  }

  if (primary.key === "客単価" && primary.value < 0 && actions.length < 3) {
    actions.push({
      priority: "medium",
      category: "客単価",
      title: "客単価低下の構成要因を確認",
      detail: `客単価が ${yoyText(overall.yoy.avg_price)} 低下。考えられる要因は **(1) 値引きクーポンの強化**（マラソン期の20%OFFクーポン等）、 **(2) 低単価バリエーションへのシフト**、 **(3) セット販売の減少**。販促カレンダーと商品別売上構成（バリエーション別）を確認しましょう。`,
      link: { href: "/promotions", label: "販促カレンダーへ" },
    });
  }

  if (actions.length === 0) {
    actions.push({
      priority: "low",
      category: "全体",
      title: "好調を維持。継続施策の検証を",
      detail: `売上昨対 ${yoySalesText}。好調要因（${primary.key}の${primary.value >= 0 ? "改善" : "相殺"}）の継続性を確認し、来月の打ち手を準備。**何が効いたのかの再現性チェック** が重要です。`,
    });
  }

  return { status, headline, diagnosis, findings, actions };
}
