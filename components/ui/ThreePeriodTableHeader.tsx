/**
 * 3段組テーブルヘッダー（今期 / 昨年 / 昨対）
 * Phase 11 共通化（v3 提案4）
 *
 * 使い方:
 *   <table>
 *     <ThreePeriodTableHeader
 *       leftCol={{ label: "商品", colSpan: 1 }}
 *       periods={[
 *         { label: "今期 (2026-05)", subCols: ["クリック", "広告費", "売上", "ROAS"], color: "navy" },
 *         { label: "昨年 (2025-05)", subCols: ["クリック", "広告費", "売上", "ROAS"], color: "muted" },
 *         { label: "昨対 %",         subCols: ["クリック", "広告費", "売上", "ROAS"], color: "amber" },
 *       ]}
 *     />
 *     <tbody>...</tbody>
 *   </table>
 */

export type ThreePeriodSpec = {
  label: string;
  subCols: string[];
  color?: "navy" | "muted" | "amber" | "orange";
};

type Props = {
  leftCol: { label: string; colSpan?: number; widthClass?: string };
  periods: ThreePeriodSpec[];
};

const COLOR_CLASSES: Record<NonNullable<ThreePeriodSpec["color"]>, string> = {
  navy: "bg-[var(--navy)] text-white",
  muted: "bg-[var(--surface)]/80 text-ink-muted",
  amber: "bg-[var(--amber-soft)] text-[var(--amber-deep)]",
  orange: "bg-[var(--orange-soft)] text-[var(--orange-dark)]",
};

export function ThreePeriodTableHeader({ leftCol, periods }: Props) {
  return (
    <thead>
      {/* 1段目: 期間ヘッダー（colSpan） */}
      <tr>
        <th
          rowSpan={2}
          colSpan={leftCol.colSpan ?? 1}
          className={`py-3 pl-5 pr-3 text-left eyebrow font-bold bg-[var(--surface)]/80 text-ink-muted border-b border-[var(--rule)] ${leftCol.widthClass ?? ""}`}
        >
          {leftCol.label}
        </th>
        {periods.map((p, i) => (
          <th
            key={`period-${i}`}
            colSpan={p.subCols.length}
            className={`py-2 px-3 text-center text-[11px] font-bold border-b border-l border-[var(--rule)] ${COLOR_CLASSES[p.color ?? "muted"]}`}
          >
            {p.label}
          </th>
        ))}
      </tr>
      {/* 2段目: サブ列ヘッダー */}
      <tr>
        {periods.flatMap((p, pi) =>
          p.subCols.map((sub, si) => (
            <th
              key={`sub-${pi}-${si}`}
              className={`py-2 px-3 text-right text-[11px] font-semibold text-ink-muted bg-[var(--surface)]/40 border-b border-[var(--rule)] ${si === 0 ? "border-l border-[var(--rule)]" : ""}`}
            >
              {sub}
            </th>
          )),
        )}
      </tr>
    </thead>
  );
}
