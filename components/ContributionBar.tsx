import { cn, formatYen } from "@/lib/utils";

type Props = {
  access: number;
  cvr: number;
  price: number;
};

const COLORS = {
  access: { neg: "var(--red)", pos: "var(--green)" },
  cvr: { neg: "var(--red-deep)", pos: "var(--green-deep)" },
  price: { neg: "var(--orange-dark)", pos: "var(--gold-deep)" },
};

/**
 * 主因を大きく強調＋寄与額を金額で表示。
 * 「素人でも主因が分かる」設計。
 */
export function ContributionBar({ access, cvr, price }: Props) {
  const items = [
    { key: "access" as const, label: "アクセス", value: access },
    { key: "cvr" as const, label: "CVR", value: cvr },
    { key: "price" as const, label: "客単価", value: price },
  ];
  const totalAbs = items.reduce((s, i) => s + Math.abs(i.value), 0);
  if (totalAbs === 0) return <span className="text-ink-muted text-[12px]">—</span>;

  const top = items.slice().sort((a, b) => Math.abs(b.value) - Math.abs(a.value))[0];
  const isNeg = top.value < 0;
  const topPct = Math.round((Math.abs(top.value) / totalAbs) * 100);

  return (
    <div className="flex items-center gap-3 min-w-[240px]">
      {/* 主因バッジ（大きく） */}
      <div
        className={cn(
          "shrink-0 px-2.5 py-1 rounded-md text-[12px] font-bold leading-none whitespace-nowrap",
          isNeg ? "bg-[var(--red-soft)] text-[var(--red-deep)]" : "bg-[var(--green-soft)] text-[var(--green-deep)]",
        )}
      >
        {top.label} {topPct}%
      </div>
      {/* 横バー */}
      <div className="flex-1 min-w-0">
        <div className="flex h-2.5 overflow-hidden rounded-sm bg-[var(--surface-2)]">
          {items.map((i) => {
            const pct = (Math.abs(i.value) / totalAbs) * 100;
            const color = i.value < 0 ? COLORS[i.key].neg : COLORS[i.key].pos;
            return (
              <div
                key={i.key}
                style={{ width: `${pct}%`, backgroundColor: color }}
                title={`${i.label}: ${i.value >= 0 ? "+" : "▲"}${formatYen(Math.abs(i.value))}円 (${pct.toFixed(0)}%)`}
              />
            );
          })}
        </div>
        {/* キャプション */}
        <div className="flex gap-2 mt-1 text-[10px] text-ink-muted">
          {items.map((i) => (
            <span key={i.key} className="flex items-center gap-1">
              <span
                className="w-2 h-2 rounded-sm shrink-0"
                style={{ backgroundColor: i.value < 0 ? COLORS[i.key].neg : COLORS[i.key].pos }}
              />
              {i.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
