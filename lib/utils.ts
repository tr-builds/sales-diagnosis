import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatJPY(amount: number): string {
  if (Math.abs(amount) >= 100000000) {
    return `${(amount / 100000000).toFixed(1)}億円`;
  }
  if (Math.abs(amount) >= 10000) {
    return `${(amount / 10000).toFixed(0)}万円`;
  }
  return `${Math.round(amount).toLocaleString("ja-JP")}円`;
}

/** 「140,000」形式（円マークなし、カンマ区切りのフル桁数） */
export function formatYen(amount: number | null | undefined): string {
  if (amount == null) return "—";
  return Math.round(amount).toLocaleString("ja-JP");
}

/** 「140,000円」形式（円マーク付き、カンマ区切りのフル桁数） */
export function formatYenFull(amount: number | null | undefined): string {
  if (amount == null) return "—";
  return `${Math.round(amount).toLocaleString("ja-JP")}円`;
}

/**
 * 指定の日付に確定データが存在するかを判定（クライアント側でも使える純粋関数）。
 * latestDate（YYYY-MM-DD 文字列）以下の date のみ true。
 */
export function isDataAvailable(date: string, latestDate: string | null): boolean {
  if (!latestDate) return false;
  return date.slice(0, 10) <= latestDate.slice(0, 10);
}

export function formatPct(value: number, fractionDigits: number = 1): string {
  return `${(value * 100).toFixed(fractionDigits)}%`;
}

export function formatYoY(thisYear: number, lastYear: number): string {
  if (lastYear === 0) return "—";
  const ratio = (thisYear - lastYear) / lastYear;
  const sign = ratio >= 0 ? "+" : "▲";
  return `${sign}${Math.abs(ratio * 100).toFixed(1)}%`;
}

/**
 * 商品名から販促・順位・付加情報の装飾を除去して短縮表示する。
 *  - 【...】内の装飾文言（クーポン/ランキング/評価/実績/SALE 等）を削除
 *  - 先頭の販促プレフィックス（「マラソン限定20%クーポン！」「ご予約品」など）を削除
 *  - 単独バッジ（送料無料 / 新発売 など）を削除
 *  - 余分なスペースを整理し、最大40文字程度に短縮
 */
const PROMO_HINT_RE = /(クーポン|ランキング|販売実績|高評価|楽天[0-9０-９]|楽天1位|楽天市場|SALE|セール|期間限定|送料無料|タイムセール|キャンペーン|半額|OFF|新発売|新登場|特価|★|☆|No\.?[0-9０-９]|レビュー高評価|お買い得|限定)/i;

// 先頭プレフィックスとして除去するパターン（句末 ！/!/】 まで）
const HEAD_PROMO_RES = [
  /^(マラソン限定[0-9０-９%％]*クーポン[！!]+\s*)/,
  /^(マラソン限定[0-9０-９%％]*\s*)/,
  /^([0-9０-９]+%[OoＯｏ][Ff][Ff][！!]+\s*)/,
  /^(クーポン配布中[！!]+\s*)/,
  /^(セール中[！!]+\s*)/,
  /^(タイムセール[！!]*\s*)/,
  /^(期間限定[！!]*\s*)/,
  /^(ご予約品\s*)/,
  /^(新発売[！!]*\s*)/,
  /^(新登場[！!]*\s*)/,
];

const STANDALONE_BADGE_RE = /(ご予約品|予約販売|予約受付|送料無料|新着|本日限定|まとめ買い|お買い得|【新発売】|【新登場】|【ランキング1位】|楽天ランキング[0-9０-９]+位獲得|レビュー高評価[0-9０-９.]*)/g;

export function sanitizeProductName(raw: string | null | undefined): string {
  if (!raw) return "";
  let s = raw;
  // 1. 【...】内に販促ヒントがあればブロックごと削除（複数あれば順次）
  for (let i = 0; i < 3; i++) {
    const before = s;
    s = s.replace(/【[^】]*】/g, (m) => (PROMO_HINT_RE.test(m) ? "" : m));
    if (s === before) break;
  }
  // 2. 先頭の販促プレフィックスを順次除去
  for (let i = 0; i < 3; i++) {
    const before = s;
    for (const re of HEAD_PROMO_RES) s = s.replace(re, "");
    s = s.trimStart();
    if (s === before) break;
  }
  // 3. 単独バッジを削除
  s = s.replace(STANDALONE_BADGE_RE, "");
  // 4. 連続空白を整理
  s = s.replace(/[\s　]+/g, " ").trim();
  // 5. 「｜| / 》>」より前を本体として優先
  const sep = s.search(/[｜|》>]|\s\/\s/);
  if (sep > 8) s = s.slice(0, sep).trim();
  // 6. 長すぎる場合は切り詰め（全角40字目安）
  if (s.length > 42) s = s.slice(0, 40) + "…";
  return s;
}
