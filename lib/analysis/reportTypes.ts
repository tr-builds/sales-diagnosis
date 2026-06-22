/**
 * AI 分析リポートの共通型。
 * 全ページ（広告・トレンド・商品・アフィリ・SEO・メルマガ・イベント・ダッシュボード）で統一。
 * リポート形式：エグゼクティブサマリー（headline）+ 複数セクション（見出し+段落）。
 */

export type Tone = "info" | "warning" | "alert" | "good";

export type ReportSection = {
  /** セクション番号（例: "I", "II"）。任意 */
  eyebrow?: string;
  /** セクション見出し（例: "全体トレンド"） */
  heading: string;
  /** 段落配列（**bold** 対応） */
  paragraphs: string[];
};

export type AiReport = {
  tone: Tone;
  headline: string;          // 1〜2文の総括（**bold** 対応）
  sections: ReportSection[];
};
