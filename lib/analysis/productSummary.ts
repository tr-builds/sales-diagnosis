import type { ProductCompare } from "./products";
import type { ChannelBreakdown } from "./channels";
import { formatYenFull, sanitizeProductName } from "../utils";

export type ProductAnalysis = {
  status: "alert" | "warning" | "good";
  headline: string;       // 1〜2文の総括
  detail: string;         // 詳しい説明
  drivers: Array<{        // 改善/悪化の主要ドライバー
    kind: "decline" | "growth";
    label: string;        // 「アクセスの低下」など
    text: string;
  }>;
  channelHint?: string;   // チャネル別の所見（広告 / SEO / アフィリ）
};

function pickLargest(items: { label: string; value: number }[]) {
  return [...items].sort((a, b) => Math.abs(b.value) - Math.abs(a.value))[0];
}

function yoyText(a: number, b: number): string {
  if (b === 0) return "—";
  const r = (a - b) / b;
  const sign = r >= 0 ? "+" : "▲";
  return `${sign}${Math.abs(r * 100).toFixed(1)}%`;
}

export function buildProductAnalysis(
  product: ProductCompare,
  channels: ChannelBreakdown,
): ProductAnalysis {
  const deltaSales = product.delta.sales;
  const isDown = deltaSales < 0;
  const name = sanitizeProductName(product.name);

  // 要素別寄与
  const effects = [
    { label: "アクセス", value: product.delta.accessEffect, ty: product.thisYear.access, ly: product.lastYear.access },
    { label: "CVR", value: product.delta.cvrEffect, ty: product.thisYear.cvr, ly: product.lastYear.cvr },
    { label: "客単価", value: product.delta.priceEffect, ty: product.thisYear.avg_price, ly: product.lastYear.avg_price },
  ];
  const top = pickLargest(effects.map((e) => ({ label: e.label, value: e.value })));
  const topEffect = effects.find((e) => e.label === top.label)!;
  const negCount = effects.filter((e) => e.value < 0).length;

  const status: ProductAnalysis["status"] = !isDown
    ? "good"
    : Math.abs(deltaSales) > 200000
      ? "alert"
      : "warning";

  // ヘッドライン
  let headline: string;
  if (isDown) {
    headline = `「${name}」は **${top.label}の${top.value < 0 ? "低下" : "上昇"}** が主要因で売上 ${formatYenFull(Math.abs(deltaSales))} の下落。`;
  } else {
    headline = `「${name}」は売上 ${formatYenFull(deltaSales)} の増加（昨対）。${top.label}の${top.value > 0 ? "改善" : "低下"}が主要因。`;
  }

  // 詳細説明
  const otherDecliners = effects.filter((e) => e.label !== top.label && e.value < 0);
  const detail = isDown
    ? `${top.label}は昨対 ${yoyText(topEffect.ty, topEffect.ly)}。これにより売上に約 ${formatYenFull(Math.abs(top.value))} のマイナスインパクト。${
        negCount >= 2
          ? `さらに${otherDecliners.map((e) => e.label).join("・")}も同時に悪化しているため、価格変更・ページ改修・カテゴリ移動など複数要因が重なっている可能性。`
          : `他の指標（${effects.filter((e) => e.label !== top.label).map((e) => e.label).join("・")}）は維持または改善しています。`
      }`
    : `${top.label}が昨対 ${yoyText(topEffect.ty, topEffect.ly)}と${top.value > 0 ? "好調" : "悪化"}。この好調要因（広告強化・SEO上昇・販促等）を他商品にも展開できないか確認しましょう。`;

  // ドライバー（チャネル別の所見）
  const drivers: ProductAnalysis["drivers"] = [];
  if (top.label === "アクセス" && isDown) {
    const adAcc = channels.ad.thisYear.access;
    const adAccLY = channels.ad.lastYear.access;
    const seoAcc = channels.seo.thisYear.access;
    const seoAccLY = channels.seo.lastYear.access;
    const adDown = adAccLY > 0 && adAcc < adAccLY * 0.85;
    const seoDown = seoAccLY > 0 && seoAcc < seoAccLY * 0.85;

    if (adDown && !seoDown) {
      drivers.push({
        kind: "decline",
        label: "広告アクセスが大幅減",
        text: `広告経由のクリック数が昨対で大きく低下しています（${yoyText(adAcc, adAccLY)}）。SEO は維持できているため、 **広告詳細 で AI/KW 設定と上限CPCを確認** してください。`,
      });
    } else if (seoDown && !adDown) {
      drivers.push({
        kind: "decline",
        label: "SEO 経由のアクセスが減少",
        text: `広告以外（SEO・カテゴリ流入等）のアクセスが昨対で低下（${yoyText(seoAcc, seoAccLY)}）。 **検索順位の低下・商品ページのSEO要因** が疑われます。`,
      });
    } else if (adDown && seoDown) {
      drivers.push({
        kind: "decline",
        label: "広告・SEO 両方で減少",
        text: `広告と SEO どちらも昨対で減少。 **在庫切れ・販売停止・カテゴリ移動・店舗全体の問題** が疑われます。在庫履歴の確認を最優先に。`,
      });
    } else {
      drivers.push({
        kind: "decline",
        label: "アクセス低下の経路は要確認",
        text: "広告・SEO ともに大きな悪化は見られませんが、合計でアクセスが下落。流入源別データ（Phase2）の取得後にさらに細かい分析が可能です。",
      });
    }
  } else if (top.label === "CVR" && isDown) {
    drivers.push({
      kind: "decline",
      label: "CVR 低下の確認ポイント",
      text: "CVR が低下している場合、 **(1) 商品ページの価格変更、(2) レビュー悪化、(3) 在庫表示「残りわずか」演出の消失、(4) 競合の参入** が考えられます。商品ページの直近の更新履歴を確認してください。",
    });
  } else if (top.label === "客単価" && isDown) {
    drivers.push({
      kind: "decline",
      label: "客単価低下の確認ポイント",
      text: "客単価の低下は **(1) 値引きクーポンの強化、(2) 単価の低いバリエーション中心の販売、(3) セット販売の減少** が主な要因。販促カレンダーと商品バリエーション別売上を確認しましょう。",
    });
  } else if (!isDown) {
    drivers.push({
      kind: "growth",
      label: "好調要因の確認",
      text: "売上が伸びている要因を特定し、他商品へ展開できないか検討してください。",
    });
  }

  // チャネル別所見（CVR 比較）
  let channelHint: string | undefined;
  const adCvr = channels.ad.thisYear.cvr;
  const seoCvr = channels.seo.thisYear.cvr;
  if (adCvr > 0 && seoCvr > 0) {
    const ratio = adCvr / seoCvr;
    if (ratio < 0.5) {
      channelHint = `広告経由のCVR (${(adCvr * 100).toFixed(2)}%) は SEO経由 (${(seoCvr * 100).toFixed(2)}%) の半分以下。 **広告KWの質を見直す** 余地あり。`;
    } else if (ratio > 2) {
      channelHint = `広告経由のCVR (${(adCvr * 100).toFixed(2)}%) は SEO経由の2倍以上で非常に良好。広告予算の追加投下が有効な可能性。`;
    }
  }

  return { status, headline, detail, drivers, channelHint };
}
