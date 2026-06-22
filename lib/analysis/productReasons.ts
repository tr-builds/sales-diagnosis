import type { ProductCompare } from "./products";

export type ReasonLabel = {
  code:
    | "access_drop"
    | "cvr_drop"
    | "price_drop"
    | "access_up"
    | "cvr_up"
    | "price_up"
    | "out_of_stock"
    | "new"
    | "discontinued"
    | "stable";
  label: string;
  color: "red" | "amber" | "green" | "gray";
};

/**
 * 商品ごとの「悪化理由ラベル」を返す（最大2件）
 */
export function getReasonLabels(p: ProductCompare): ReasonLabel[] {
  const out: ReasonLabel[] = [];
  const ty = p.thisYear;
  const ly = p.lastYear;

  // 新商品 / 廃止
  if (ly.sales === 0 && ty.sales > 0) {
    return [{ code: "new", label: "新規追加", color: "green" }];
  }
  if (ty.sales === 0 && ly.sales > 0) {
    if (ty.access === 0) {
      return [{ code: "out_of_stock", label: "販売停止/在庫切れ疑い", color: "red" }];
    }
    return [{ code: "discontinued", label: "売上ゼロ", color: "red" }];
  }

  const effects = [
    { key: "access_drop", label: "アクセス減少", val: p.delta.accessEffect, dir: "down" as const },
    { key: "cvr_drop", label: "CVR悪化", val: p.delta.cvrEffect, dir: "down" as const },
    { key: "price_drop", label: "客単価低下", val: p.delta.priceEffect, dir: "down" as const },
  ];
  const negs = effects.filter((e) => e.val < 0).sort((a, b) => a.val - b.val);
  for (const n of negs.slice(0, 2)) {
    out.push({ code: n.key as ReasonLabel["code"], label: n.label, color: "red" });
  }

  if (out.length === 0) {
    // 全てプラス
    const pos = effects.filter((e) => e.val > 0).sort((a, b) => b.val - a.val)[0];
    if (pos) {
      const labelMap: Record<string, string> = {
        access_drop: "アクセス増加",
        cvr_drop: "CVR改善",
        price_drop: "客単価上昇",
      };
      out.push({ code: "access_up", label: labelMap[pos.key], color: "green" });
    } else {
      out.push({ code: "stable", label: "横這い", color: "gray" });
    }
  }

  return out;
}

/**
 * 商品ごとの「成功要因ラベル」を返す（最大3件、上昇商品用）
 * getReasonLabels の対称版。
 */
export function getGrowthLabels(p: ProductCompare): ReasonLabel[] {
  const out: ReasonLabel[] = [];
  const ty = p.thisYear;
  const ly = p.lastYear;

  // 新商品（昨年売上ゼロ）
  if (ly.sales === 0 && ty.sales > 0) {
    return [{ code: "new", label: "新規追加 / 新商品", color: "green" }];
  }
  // 急成長
  if (ly.sales > 0 && ty.sales >= ly.sales * 2) {
    out.push({ code: "access_up", label: "売上が昨対2倍以上（急成長）", color: "green" });
  }

  const effects = [
    { key: "access_up" as const, label: "アクセス急増", val: p.delta.accessEffect },
    { key: "cvr_up" as const, label: "CVR大幅改善", val: p.delta.cvrEffect },
    { key: "price_up" as const, label: "客単価上昇", val: p.delta.priceEffect },
  ];
  const positives = effects.filter((e) => e.val > 0).sort((a, b) => b.val - a.val);
  for (const e of positives.slice(0, 2)) {
    if (out.find((o) => o.code === e.key)) continue;
    out.push({ code: e.key, label: e.label, color: "green" });
  }

  // 主力商品（売上規模が大きい）が伸びてる場合
  if (ty.sales >= 1_000_000 && p.delta.sales > 0) {
    out.push({ code: "stable", label: "主力商品の上振れ", color: "amber" });
  }

  if (out.length === 0) {
    out.push({ code: "stable", label: "微増", color: "gray" });
  }

  return out.slice(0, 3);
}

export type DominantFactor = {
  key: "アクセス" | "CVR" | "客単価";
  value: number;
  share: number;     // |val| / total|val|
  direction: "up" | "down";
};

export function getDominantFactor(p: ProductCompare): DominantFactor {
  const effects = [
    { key: "アクセス" as const, value: p.delta.accessEffect },
    { key: "CVR" as const, value: p.delta.cvrEffect },
    { key: "客単価" as const, value: p.delta.priceEffect },
  ];
  const total = effects.reduce((s, e) => s + Math.abs(e.value), 0);
  const top = effects.slice().sort((a, b) => Math.abs(b.value) - Math.abs(a.value))[0];
  return {
    key: top.key,
    value: top.value,
    share: total === 0 ? 0 : Math.abs(top.value) / total,
    direction: top.value >= 0 ? "up" : "down",
  };
}
