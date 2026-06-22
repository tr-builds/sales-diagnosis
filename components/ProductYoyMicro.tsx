/**
 * 商品行内に表示する「4指標 YoY ミニビュー」。
 * 売上 / アクセス / CVR / 客単価 の昨対 % をバッジで横並びに表示。
 * 「キー要因」（最大寄与）を強調ボーダーで示す。
 */
import type { ProductCompare } from "@/lib/analysis/products";
import { cn } from "@/lib/utils";

type Props = {
  p: ProductCompare;
};

function ratio(cur: number, last: number): number | null {
  if (last === 0) return null;
  return (cur - last) / last;
}

function badge(yoy: number | null, opts?: { isKey?: boolean; label: string }) {
  const label = opts?.label ?? "";
  if (yoy == null) {
    return (
      <div className={cn(
        "px-2 py-1 rounded text-[10px] num text-center min-w-[58px] border",
        opts?.isKey ? "border-ink/40 bg-[var(--paper-warm)]" : "border-[var(--rule)] bg-paper",
      )}>
        <div className="eyebrow text-ink-faint">{label}</div>
        <div className="text-ink-faint font-bold mt-0.5">—</div>
      </div>
    );
  }
  const isUp = yoy >= 0;
  const isLargeChange = Math.abs(yoy) >= 0.05;
  const fg = !isLargeChange ? "text-ink-muted"
    : isUp ? "text-[var(--green-deep)]" : "text-[var(--red-deep)]";
  const bg = !isLargeChange ? "bg-paper"
    : isUp ? "bg-[var(--green-soft)]/40" : "bg-[var(--red-soft)]/40";
  const arrow = !isLargeChange ? "—" : isUp ? "▲" : "▼";

  return (
    <div className={cn(
      "px-2 py-1 rounded text-[10px] num text-center min-w-[58px] border",
      bg,
      opts?.isKey ? "border-ink/40 ring-1 ring-ink/15" : "border-[var(--rule)]",
    )}>
      <div className="eyebrow text-ink-muted">{label}</div>
      <div className={cn("font-bold mt-0.5 text-[11px]", fg)}>
        {arrow}{Math.abs(yoy * 100).toFixed(0)}%
      </div>
    </div>
  );
}

export function ProductYoyMicro({ p }: Props) {
  const salesYoy = ratio(p.thisYear.sales, p.lastYear.sales);
  const accessYoy = ratio(p.thisYear.access, p.lastYear.access);
  const cvrYoy = ratio(p.thisYear.cvr, p.lastYear.cvr);
  const priceYoy = ratio(p.thisYear.avg_price, p.lastYear.avg_price);

  // キー要因（売上寄与額が最大の要素）
  const effects = [
    { key: "access" as const, abs: Math.abs(p.delta.accessEffect) },
    { key: "cvr" as const, abs: Math.abs(p.delta.cvrEffect) },
    { key: "price" as const, abs: Math.abs(p.delta.priceEffect) },
  ].sort((a, b) => b.abs - a.abs);
  const keyDriver = effects[0]?.abs > 0 ? effects[0].key : null;

  return (
    <div className="flex flex-wrap gap-1.5 mt-2">
      {badge(salesYoy, { label: "売上" })}
      {badge(accessYoy, { label: "アクセス", isKey: keyDriver === "access" })}
      {badge(cvrYoy, { label: "CVR", isKey: keyDriver === "cvr" })}
      {badge(priceYoy, { label: "客単価", isKey: keyDriver === "price" })}
    </div>
  );
}
