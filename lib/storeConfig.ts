/**
 * 表示名（サイドバー/タイトル/各ページの eyebrow）を環境変数で切替。
 *   STORE_DISPLAY_NAME=サンプル商店
 *   STORE_FULL_NAME=サンプル商店 楽天市場店
 *   STORE_BADGE=サ（サイドバーの丸アイコン1文字）
 *   STORE_RAKUTEN_CODE=sample-shop（楽天店舗ID＝item.rakuten.co.jp/<ここ>/）
 * 未設定なら下記サンプル店舗のデフォルト。
 */
export const STORE_DISPLAY_NAME = process.env.STORE_DISPLAY_NAME || "サンプル商店";
export const STORE_FULL_NAME = process.env.STORE_FULL_NAME || "サンプル商店 楽天市場店";
export const STORE_BADGE = process.env.STORE_BADGE || STORE_DISPLAY_NAME.slice(0, 1);
export const STORE_RAKUTEN_CODE = process.env.STORE_RAKUTEN_CODE || "sample-shop";
