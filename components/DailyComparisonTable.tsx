import type { DailyComparisonRow } from "@/lib/analysis/overall";
import { cn, formatYen, isDataAvailable } from "@/lib/utils";

type DayVerdict = "good" | "soft-good" | "neutral" | "soft-bad" | "bad" | "unknown";

function dayVerdict(row: DailyComparisonRow, latestDataDate: string | null): DayVerdict {
  // 原則A: 未確定日（最新データ日より後）は unknown 扱い
  if (!isDataAvailable(row.date, latestDataDate)) return "unknown";
  const ys = row.yoy.sales;
  if (ys == null && row.thisYear.sales == null) return "unknown";
  if (ys == null) return "neutral";
  if (ys >= 0.10) return "good";
  if (ys >= 0.03) return "soft-good";
  if (ys <= -0.10) return "bad";
  if (ys <= -0.03) return "soft-bad";
  return "neutral";
}

function verdictBadge(v: DayVerdict) {
  switch (v) {
    case "good":
      return { label: "好調", cls: "bg-[var(--green-soft)] text-[var(--green-deep)]" };
    case "soft-good":
      return { label: "やや好調", cls: "bg-[var(--green-soft)]/60 text-[var(--green-deep)]" };
    case "soft-bad":
      return { label: "やや悪化", cls: "bg-[var(--red-soft)]/60 text-[var(--red-deep)]" };
    case "bad":
      return { label: "悪化", cls: "bg-[var(--red-soft)] text-[var(--red-deep)]" };
    case "unknown":
      return { label: "未集計", cls: "bg-[var(--surface)] text-ink-muted" };
    default:
      return { label: "横這い", cls: "bg-[var(--surface)] text-ink-soft" };
  }
}

function yoyCellStyle(yoy: number | null): { bg: string; fg: string; arrow: string } {
  if (yoy == null) return { bg: "", fg: "text-ink-muted", arrow: "—" };
  const abs = Math.abs(yoy);
  if (abs < 0.03) return { bg: "", fg: "text-ink-soft", arrow: "−" };
  if (yoy > 0) {
    if (abs < 0.10) return { bg: "bg-[var(--green-soft)]/50", fg: "text-[var(--green-deep)]", arrow: "▲" };
    if (abs < 0.30) return { bg: "bg-[var(--green-soft)]", fg: "text-[var(--green-deep)]", arrow: "▲" };
    return { bg: "bg-[var(--green)]/15", fg: "text-[var(--green-deep)]", arrow: "▲" };
  }
  if (abs < 0.10) return { bg: "bg-[var(--red-soft)]/50", fg: "text-[var(--red-deep)]", arrow: "▼" };
  if (abs < 0.30) return { bg: "bg-[var(--red-soft)]", fg: "text-[var(--red-deep)]", arrow: "▼" };
  return { bg: "bg-[var(--red)]/15", fg: "text-[var(--red-deep)]", arrow: "▼" };
}

function YoY({ value }: { value: number | null }) {
  const { fg, arrow } = yoyCellStyle(value);
  if (value == null) return <span className={cn("num text-[12px]", fg)}>—</span>;
  return (
    <span className={cn("num text-[12px] font-bold inline-flex items-baseline gap-0.5", fg)}>
      <span className="text-[10px]">{arrow}</span>
      {Math.abs(value * 100).toFixed(1)}
      <span className="opacity-70 ml-0.5 font-medium text-[10px]">%</span>
    </span>
  );
}

function NumCell({ value, unit, dim }: { value: number | null; unit?: string; dim?: boolean }) {
  if (value == null) return <span className={cn("text-[13px]", dim ? "text-ink-faint" : "text-ink-muted")}>—</span>;
  return (
    <span className={cn("num text-[13px]", dim ? "text-ink-faint" : "text-ink font-medium")}>
      {value.toLocaleString("ja-JP")}
      {unit && <span className={cn("text-[10px] ml-0.5", dim ? "text-ink-faint" : "text-ink-muted")}>{unit}</span>}
    </span>
  );
}

function YenCell({ value, dim }: { value: number | null; dim?: boolean }) {
  if (value == null) return <span className={cn("text-[13px]", dim ? "text-ink-faint" : "text-ink-muted")}>—</span>;
  return <span className={cn("num text-[13px]", dim ? "text-ink-faint" : "text-ink font-medium")}>{formatYen(value)}</span>;
}

function PctCell({ value, dim }: { value: number | null; dim?: boolean }) {
  if (value == null) return <span className={cn("text-[13px]", dim ? "text-ink-faint" : "text-ink-muted")}>—</span>;
  return <span className={cn("num text-[13px]", dim ? "text-ink-faint" : "text-ink font-medium")}>{(value * 100).toFixed(2)}%</span>;
}

export function DailyComparisonTable({ rows, latestDataDate, maxRows }: { rows: DailyComparisonRow[]; latestDataDate: string | null; maxRows?: number }) {
  const displayRows = maxRows != null ? rows.slice(0, maxRows) : rows;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="text-left text-ink-muted bg-[var(--surface)]/80">
            <th className="py-3 pl-4 pr-3 eyebrow font-bold" rowSpan={2}>日付</th>
            <th className="py-3 px-3 eyebrow font-bold text-center" rowSpan={2}>評価</th>
            <th className="py-3 px-3 eyebrow font-bold text-right border-l border-[var(--rule)]" colSpan={3}>売上</th>
            <th className="py-3 px-3 eyebrow font-bold text-right border-l border-[var(--rule)]" colSpan={3}>アクセス</th>
            <th className="py-3 px-3 eyebrow font-bold text-right border-l border-[var(--rule)]" colSpan={3}>CVR</th>
            <th className="py-3 px-3 pr-4 eyebrow font-bold text-right border-l border-[var(--rule)]" colSpan={3}>客単価</th>
          </tr>
          <tr className="text-right text-[11px] text-ink-muted bg-[var(--surface)]/80">
            <SubHead />
            <SubHead />
            <SubHead />
            <SubHead last />
          </tr>
        </thead>
        <tbody>
          {displayRows.map((r) => {
            const isWeekend = r.weekday === "土" || r.weekday === "日";
            const verdict = dayVerdict(r, latestDataDate);
            const isUnknown = verdict === "unknown";
            const v = verdictBadge(verdict);
            return (
              <tr
                key={r.date}
                className={cn(
                  "border-t border-[var(--rule)]",
                  isWeekend && !isUnknown && "bg-[var(--paper-warm)]",
                  isUnknown && "bg-[var(--surface)]/30",
                )}
              >
                <td className="py-3 pl-4 pr-3 align-middle whitespace-nowrap">
                  <div className="flex items-baseline gap-2">
                    <span className={cn("num text-[14px] font-bold", isUnknown ? "text-ink-faint" : "text-ink")}>
                      {r.date.slice(5)}
                    </span>
                    <span className={cn("text-[11px] font-medium", isWeekend ? "text-[var(--red-deep)]" : "text-ink-muted")}>
                      {r.weekday}
                    </span>
                  </div>
                </td>
                <td className="py-3 px-3 text-center">
                  <span className={cn("inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold whitespace-nowrap", v.cls)}>
                    {v.label}
                  </span>
                </td>
                <CellTriplet
                  cur={<YenCell value={r.thisYear.sales} dim={isUnknown} />}
                  prev={<YenCell value={r.lastYear.sales} dim={isUnknown} />}
                  yoy={isUnknown ? null : r.yoy.sales}
                />
                <CellTriplet
                  cur={<NumCell value={r.thisYear.access} dim={isUnknown} />}
                  prev={<NumCell value={r.lastYear.access} dim={isUnknown} />}
                  yoy={isUnknown ? null : r.yoy.access}
                />
                <CellTriplet
                  cur={<PctCell value={r.thisYear.cvr} dim={isUnknown} />}
                  prev={<PctCell value={r.lastYear.cvr} dim={isUnknown} />}
                  yoy={isUnknown ? null : r.yoy.cvr}
                />
                <CellTriplet
                  last
                  cur={<YenCell value={r.thisYear.avg_price} dim={isUnknown} />}
                  prev={<YenCell value={r.lastYear.avg_price} dim={isUnknown} />}
                  yoy={isUnknown ? null : r.yoy.avg_price}
                />
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function SubHead({ last }: { last?: boolean }) {
  return (
    <>
      <th className="py-2 px-2 font-bold border-l border-[var(--rule)] text-right">今期</th>
      <th className="py-2 px-2 font-bold text-right">昨年</th>
      <th className={cn("py-2 px-2 font-bold text-right", last && "pr-4")}>昨対</th>
    </>
  );
}

function CellTriplet({
  cur,
  prev,
  yoy,
  last,
}: {
  cur: React.ReactNode;
  prev: React.ReactNode;
  yoy: number | null;
  last?: boolean;
}) {
  const { bg } = yoyCellStyle(yoy);
  return (
    <>
      <td className="py-3 px-2.5 text-right border-l border-[var(--rule)]">{cur}</td>
      <td className="py-3 px-2.5 text-right">{prev}</td>
      <td className={cn("py-3 px-2.5 text-right", last && "pr-4", bg)}>
        <YoY value={yoy} />
      </td>
    </>
  );
}
