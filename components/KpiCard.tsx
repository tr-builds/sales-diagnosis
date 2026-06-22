import { Sparkline } from "./Sparkline";
import { cn } from "@/lib/utils";

type IconKey = "sales" | "access" | "cvr" | "avg_price";

type Props = {
  label: string;
  labelEn?: string;
  value: string;
  unit?: string;
  yoy?: number | null;
  prevValue?: string;
  spark?: Array<{ x: string; thisYear: number | null; lastYear?: number | null }>;
  sparkColor?: "blue" | "green" | "red" | "amber";
  icon?: IconKey;
};

const ICON_THEME: Record<IconKey, { bg: string; color: string }> = {
  sales:     { bg: "bg-[var(--blue-soft)]",   color: "text-[var(--blue)]" },
  access:    { bg: "bg-[var(--green-soft)]",  color: "text-[var(--green)]" },
  cvr:       { bg: "bg-[var(--purple-soft)]", color: "text-[var(--purple)]" },
  avg_price: { bg: "bg-[var(--amber-soft)]",  color: "text-[var(--amber)]" },
};

function Icon({ name }: { name: IconKey }) {
  const common = "w-6 h-6";
  switch (name) {
    case "sales":
      return (
        <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M8 9l8 0" />
          <path d="M8 13l8 0" />
          <path d="M9 16l3 3 3-3" />
          <path d="M12 5v14" />
        </svg>
      );
    case "access":
      return (
        <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case "cvr":
      return (
        <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z" />
        </svg>
      );
    case "avg_price":
      return (
        <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
          <line x1="3" y1="6" x2="21" y2="6" />
          <path d="M16 10a4 4 0 0 1-8 0" />
        </svg>
      );
  }
}

function YoYBadge({ value }: { value: number | null | undefined }) {
  if (value == null) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[12px] font-semibold bg-[var(--surface)] text-ink-muted">
        —
      </span>
    );
  }
  const isUp = value >= 0;
  const intensity = Math.min(1, Math.abs(value));
  const isStrong = intensity > 0.1;
  const bg = isUp
    ? isStrong ? "bg-[var(--green-soft)] text-[var(--green-deep)]" : "bg-[var(--green-soft)]/60 text-green"
    : isStrong ? "bg-[var(--red-soft)] text-[var(--red-deep)]" : "bg-[var(--red-soft)]/60 text-red";
  const arrow = isUp ? "▲" : "▼";
  return (
    <span className={cn("inline-flex items-center gap-1 px-2 py-1 rounded-md text-[12px] font-bold num", bg)}>
      <span className="text-[10px]">{arrow}</span>
      {Math.abs(value * 100).toFixed(1)}<span className="text-[10px] ml-0.5 opacity-70">%</span>
    </span>
  );
}

export function KpiCard({
  label,
  labelEn,
  value,
  unit,
  yoy,
  prevValue,
  spark,
  sparkColor = "blue",
  icon,
}: Props) {
  const theme = icon ? ICON_THEME[icon] : null;
  return (
    <div className="bg-paper border border-[var(--rule)] rounded-lg p-5">
      <div className="flex items-start gap-3 mb-3">
        {icon && theme && (
          <div className={cn("shrink-0 w-11 h-11 rounded-full flex items-center justify-center", theme.bg, theme.color)}>
            <Icon name={icon} />
          </div>
        )}
        <div className="flex-1 min-w-0">
          <div className="text-[13px] font-bold text-ink">{label}</div>
          {labelEn && <div className="eyebrow mt-0.5">{labelEn}</div>}
        </div>
        <YoYBadge value={yoy} />
      </div>
      <div className="flex items-baseline gap-2 min-w-0 flex-wrap">
        <span className="num text-[28px] lg:text-[30px] font-bold text-ink leading-none tracking-tight truncate">{value}</span>
        {unit && <span className="text-[13px] text-ink-muted font-medium shrink-0">{unit}</span>}
        {prevValue && (
          <span className="num text-[11.5px] text-ink-muted font-medium whitespace-nowrap ml-auto">{prevValue}</span>
        )}
      </div>
      {spark && spark.length > 0 && (
        <div className="-mx-1 mt-3">
          <Sparkline data={spark} color={sparkColor} height={42} />
        </div>
      )}
    </div>
  );
}
