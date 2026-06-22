import { cn, formatJPY, formatPct } from "@/lib/utils";

type Props = {
  label: string;
  labelEn?: string;
  value: string;
  unit?: string;
  yoy?: number | null;
  hint?: string;
};

export function MetricCard({ label, labelEn, value, unit, yoy, hint }: Props) {
  const yoyText =
    yoy == null ? "—" : `${yoy >= 0 ? "+" : "▲"}${Math.abs(yoy * 100).toFixed(1)}%`;
  const yoyColor =
    yoy == null
      ? "text-[var(--ink-muted)]"
      : yoy >= 0
        ? "text-moss"
        : "text-vermilion";

  return (
    <div className="relative px-5 py-5 first:pl-0 last:pr-0 border-r border-[var(--rule)] last:border-r-0">
      <div className="flex items-baseline gap-2">
        <span className="text-[12px] text-[var(--ink-soft)]">{label}</span>
        {labelEn && <span className="eyebrow">{labelEn}</span>}
      </div>
      <div className="mt-3 flex items-baseline gap-1">
        <span className="num text-[34px] leading-none text-[var(--ink)]">{value}</span>
        {unit && <span className="text-[12px] text-[var(--ink-muted)] ml-0.5">{unit}</span>}
      </div>
      <div className={cn("mt-3 num text-[12px]", yoyColor)}>
        <span className="opacity-60 mr-1">昨対</span>
        {yoyText}
      </div>
      {hint && (
        <div className="mt-1 text-[11px] text-[var(--ink-muted)] num">
          {hint}
        </div>
      )}
    </div>
  );
}

export function ImpactBar({
  label,
  amount,
  total,
  emphasize,
}: {
  label: string;
  amount: number;
  total: number;
  emphasize?: boolean;
}) {
  const pct = total === 0 ? 0 : Math.abs(amount / total);
  const sign = amount >= 0 ? "+" : "▲";
  const color =
    amount >= 0
      ? "bg-[var(--moss)]"
      : emphasize
        ? "bg-[var(--vermilion)]"
        : "bg-[var(--vermilion-soft)]";
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between text-[13px]">
        <span className="text-[var(--ink-soft)]">{label}</span>
        <span className="num">
          <span className={amount >= 0 ? "text-moss" : "text-vermilion"}>
            {sign}{formatJPY(Math.abs(amount))}
          </span>
          <span className="ml-2 text-[11px] text-[var(--ink-muted)]">
            {formatPct(pct, 0)}
          </span>
        </span>
      </div>
      <div className="h-[3px] w-full overflow-hidden bg-[var(--rule)]">
        <div
          className={cn("h-full transition-all duration-700 ease-out", color)}
          style={{ width: `${Math.min(100, pct * 100)}%` }}
        />
      </div>
    </div>
  );
}
