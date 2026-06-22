/**
 * Recharts は SVG attribute に hex 文字列を直接書き込むため、CSS 変数を解釈できない。
 * 全チャートで使う色をここに集約し、KB ブランドトークン（globals.css の :root）と
 * 同じ値を持たせて一貫性を担保する。
 * 値を変えるときは globals.css の対応する CSS 変数も合わせて更新すること。
 */
export const CHART = {
  // Brand
  navy: "#1A3A6C",         // var(--navy)
  navyDark: "#0D202C",     // var(--navy-dark)
  orange: "#E87142",       // var(--orange)
  orangeLight: "#F1A076",  // var(--orange-light)
  orangeSoft: "#FBE2D2",   // var(--orange-soft)
  gold: "#D7AA3B",         // var(--gold)
  // Signal
  red: "#D65040",          // var(--red)
  redDeep: "#A33020",      // var(--red-deep)
  green: "#2F8F4F",        // var(--green)
  greenDeep: "#1F6A38",    // var(--green-deep)
  amber: "#D7AA3B",        // var(--amber)
  purple: "#7C3AED",       // var(--purple)
  purpleSoft: "#F2EBFC",   // チャネル別バックグラウンド薄紫
  // Surfaces (Recharts 用に hex 必要)
  paper: "#FFFFFF",        // var(--paper)
  rule: "#DCE2EC",         // var(--rule)
  ruleStrong: "#B8C2D1",   // var(--rule-strong)
  // Ink (チャート軸ラベル等)
  ink: "#0F1B2D",          // var(--ink)
  inkMuted: "#525D72",     // var(--ink-muted)
  inkFaint: "#828B9C",     // var(--ink-faint)
  // チャート補助（昨年バーのグレー、グリッドの薄色）
  lastYearBar: "#CBD5E1",  // 昨年用の薄グレー（ink-faint より明るい）
  grid: "#E2E8F0",         // CartesianGrid（rule より明るい）
};
