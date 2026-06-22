/**
 * 軽量 SVG スパークライン（依存ライブラリなし）
 *
 * - data: 数値配列（null は穴埋め）
 * - 折れ線 + 最終点ドット + ベースライン
 * - color はトレンドで自動切替も可能（autoTrend=true）
 * - tooltip 用に各点の値を title attribute で持たせる
 */

type Props = {
  data: (number | null)[];
  labels?: string[];          // ホバーで見せたい "YYYY-MM" 等
  width?: number;
  height?: number;
  color?: string;             // 既定: var(--ink-muted)
  autoTrend?: boolean;        // true なら 終端 vs 始端で 緑/赤/紺 を自動切替
  fillOpacity?: number;       // 0 で塗りなし
  showDot?: boolean;          // 最終点にドット
};

function pickTrendColor(start: number, end: number): string {
  if (start === 0) return "var(--ink-muted)";
  const ratio = (end - start) / start;
  if (ratio >= 0.10) return "var(--green-deep)";
  if (ratio <= -0.10) return "var(--red-deep)";
  return "var(--navy)";
}

/**
 * 2値のミニ縦棒バー（昨年 vs 今期）。スパークラインの代替として、
 * 「過去 N 期分」のデータが揃わない場合（月次しかない等）の小さな比較ビュー。
 */
export function MiniCompareBars({
  current, previous, width = 60, height = 28,
  currentLabel = "今期", previousLabel = "昨年",
}: {
  current: number; previous: number;
  width?: number; height?: number;
  currentLabel?: string; previousLabel?: string;
}) {
  const max = Math.max(current, previous, 1);
  const barW = (width - 14) / 2;
  const padInner = 6;
  const x1 = 2;
  const x2 = 2 + barW + padInner;
  const h1 = Math.max(1, (previous / max) * (height - 4));
  const h2 = Math.max(1, (current / max) * (height - 4));
  const y1 = height - 2 - h1;
  const y2 = height - 2 - h2;
  const ratio = previous > 0 ? (current - previous) / previous : 0;
  const curColor = ratio >= 0.10 ? "var(--green-deep)" : ratio <= -0.10 ? "var(--red-deep)" : "var(--navy)";

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="昨年vs今期">
      <title>{`${previousLabel}: ${previous.toLocaleString("ja-JP")}\n${currentLabel}: ${current.toLocaleString("ja-JP")}`}</title>
      {/* baseline */}
      <line x1="0" y1={height - 1.5} x2={width} y2={height - 1.5} stroke="var(--rule)" strokeWidth="1" />
      {/* 昨年（薄グレー） */}
      <rect x={x1} y={y1} width={barW} height={h1} fill="var(--ink-faint)" opacity="0.6" rx="1" />
      {/* 今期（trend color） */}
      <rect x={x2} y={y2} width={barW} height={h2} fill={curColor} rx="1" />
    </svg>
  );
}

export function Sparkline({
  data, labels, width = 110, height = 28,
  color, autoTrend = true, fillOpacity = 0.15, showDot = true,
}: Props) {
  // 有効値のみ
  const valid = data.map((v, i) => ({ v, i })).filter((p) => p.v != null) as { v: number; i: number }[];
  if (valid.length < 2) {
    return (
      <svg width={width} height={height} aria-label="データ不足">
        <text x="2" y={height - 8} fontSize="10" fill="var(--ink-faint)">—</text>
      </svg>
    );
  }
  const values = valid.map((p) => p.v);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const stepX = data.length > 1 ? (width - 4) / (data.length - 1) : 0;

  const points = valid.map((p) => {
    const x = 2 + p.i * stepX;
    const y = 2 + (height - 4) * (1 - (p.v - min) / range);
    return { x, y, v: p.v, i: p.i };
  });

  const pathD = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const areaD = `${pathD} L${points[points.length - 1].x.toFixed(1)},${height - 2} L${points[0].x.toFixed(1)},${height - 2} Z`;

  const stroke = color ?? (autoTrend ? pickTrendColor(values[0], values[values.length - 1]) : "var(--ink-muted)");
  const lastPt = points[points.length - 1];

  const title = labels
    ? data.map((v, i) => `${labels[i] ?? i}: ${v == null ? "—" : v.toLocaleString("ja-JP")}`).join("\n")
    : values.join(", ");

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="アクセス推移">
      <title>{title}</title>
      {fillOpacity > 0 && <path d={areaD} fill={stroke} opacity={fillOpacity} />}
      <path d={pathD} fill="none" stroke={stroke} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
      {showDot && <circle cx={lastPt.x} cy={lastPt.y} r="2.2" fill={stroke} />}
    </svg>
  );
}
