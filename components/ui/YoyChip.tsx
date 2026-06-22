import { cn } from "@/lib/utils";

/**
 * 昨対（YoY）表示の共通チップ。
 * アプリ標準の符号規約に統一：プラス="+"（緑） / マイナス="▲"（赤）。
 * （formatYoY・MetricCard・下落額表示と同じ向き）
 *
 * - variant="plain": 色付きテキストのみ（テーブル内などの軽量表示）
 * - variant="pill" : 変化の大きさで背景濃度が変わるピル（一覧で目立たせたい時）
 * - near-zero（|value| < threshold）はグレー表示で「ほぼ横ばい」を示す
 */
type Props = {
  value: number | null;
  variant?: "plain" | "pill";
  threshold?: number;
  className?: string;
};

export function YoyChip({ value, variant = "plain", threshold = 0.03, className }: Props) {
  if (value == null) {
    return <span className={cn("num text-[11px] text-ink-faint", className)}>—</span>;
  }

  const sign = value >= 0 ? "+" : "▲";
  const abs = Math.abs(value);
  const label = `${sign}${(abs * 100).toFixed(1)}%`;

  // ほぼ横ばい
  if (abs < threshold) {
    if (variant === "pill") {
      return <span className={cn("num text-[11px] px-1.5 py-0.5 rounded text-ink-muted", className)}>{label}</span>;
    }
    return <span className={cn("num text-[11px] text-ink-muted", className)}>{label}</span>;
  }

  if (variant === "pill") {
    const cls =
      value >= 0
        ? abs >= 0.3
          ? "bg-[var(--green)] text-white"
          : abs >= 0.1
            ? "bg-[var(--green-soft)] text-[var(--green-deep)]"
            : "bg-[var(--green-soft)]/60 text-[var(--green-deep)]"
        : abs >= 0.3
          ? "bg-[var(--red)] text-white"
          : abs >= 0.1
            ? "bg-[var(--red-soft)] text-[var(--red-deep)]"
            : "bg-[var(--red-soft)]/60 text-[var(--red-deep)]";
    return <span className={cn("num text-[11px] font-bold px-1.5 py-0.5 rounded", cls, className)}>{label}</span>;
  }

  // plain
  const color = value >= 0 ? "text-green" : "text-red";
  return <span className={cn("num text-[11px] font-semibold", color, className)}>{label}</span>;
}
