import Link from "next/link";
import type { ChannelCompare } from "@/lib/analysis/trend";
import { cn, formatYen, formatYenFull } from "@/lib/utils";

const CHANNEL_ACCENT = {
  overall:   { bar: "bg-[var(--navy)]",     label: "text-navy",     href: "/products" },
  other:     { bar: "bg-[var(--green)]",    label: "text-green",    href: "/products" },
  ad:        { bar: "bg-[var(--blue)]",     label: "text-blue",     href: "/ads" },
  affiliate: { bar: "bg-[var(--orange)]",   label: "text-orange",   href: "/affiliate" },
};

const CHANNEL_HREF_LABEL: Record<string, string> = {
  overall: "個別商品分析へ",
  other: "個別商品分析へ",
  ad: "広告詳細へ",
  affiliate: "アフィリエイト分析へ",
};

function YoY({ value }: { value: number | null }) {
  if (value == null) return <span className="text-ink-faint text-[12px]">—</span>;
  const isUp = value >= 0;
  const cls = isUp ? "bg-[var(--green-soft)] text-[var(--green-deep)]" : "bg-[var(--red-soft)] text-[var(--red-deep)]";
  const arrow = isUp ? "▲" : "▼";
  return (
    <span className={cn("inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[12px] font-bold num", cls)}>
      <span className="text-[10px]">{arrow}</span>
      {Math.abs(value * 100).toFixed(1)}<span className="text-[10px] opacity-70 ml-0.5">%</span>
    </span>
  );
}

function ShareBar({ value, total, color }: { value: number; total: number; color: string }) {
  const pct = total > 0 ? Math.min(100, (value / total) * 100) : 0;
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-2 bg-[var(--surface)] rounded-sm overflow-hidden">
        <div className={cn("h-full transition-all", color)} style={{ width: `${pct}%` }} />
      </div>
      <span className="num text-[11px] text-ink-muted w-10 text-right">{pct.toFixed(0)}%</span>
    </div>
  );
}

export function ChannelSummaryTable({ rows }: { rows: ChannelCompare[] }) {
  const overall = rows.find((r) => r.channel.key === "overall");
  const totalSales = overall?.channel.sales ?? 0;
  return (
    <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="bg-[var(--surface)]/60 text-ink-muted">
            <th className="py-3 pl-5 pr-3 text-left eyebrow font-semibold">チャネル</th>
            <th className="py-3 px-3 text-right eyebrow font-semibold">売上（今期）</th>
            <th className="py-3 px-3 text-right eyebrow font-semibold">昨年</th>
            <th className="py-3 px-3 text-right eyebrow font-semibold">昨対</th>
            <th className="py-3 px-3 text-left eyebrow font-semibold w-[160px]">構成比</th>
            <th className="py-3 px-3 text-right eyebrow font-semibold">アクセス</th>
            <th className="py-3 px-3 text-right eyebrow font-semibold">CVR</th>
            <th className="py-3 px-3 text-right eyebrow font-semibold">客単価</th>
            <th className="py-3 pl-3 pr-5 text-right eyebrow font-semibold">詳細</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const c = r.channel;
            const accent = CHANNEL_ACCENT[c.key];
            const isOverall = c.key === "overall";
            return (
              <tr key={c.key} className={cn("border-t border-[var(--rule)] hover:bg-[var(--paper-warm)]/60", isOverall && "bg-[var(--paper-warm)]")}>
                <td className="py-3 pl-5 pr-3">
                  <div className="flex items-center gap-2.5">
                    <span className={cn("inline-block w-1 h-5 rounded-sm", accent.bar)} />
                    <div>
                      <div className={cn("text-[14px] font-bold", accent.label)}>{c.label}</div>
                      <div className="text-[11px] text-ink-muted">{c.description}</div>
                    </div>
                  </div>
                </td>
                <td className="py-3 px-3 text-right num text-[16px] font-bold text-ink">
                  {formatYen(c.sales)}<span className="text-[11px] text-ink-muted ml-0.5">円</span>
                </td>
                <td className="py-3 px-3 text-right num text-[12px] text-ink-muted">
                  {formatYenFull(r.lastYear.sales)}
                </td>
                <td className="py-3 px-3 text-right">
                  <YoY value={r.yoy.sales} />
                </td>
                <td className="py-3 px-3">
                  {!isOverall && totalSales > 0 ? (
                    <ShareBar value={c.sales} total={totalSales} color={accent.bar} />
                  ) : (
                    <span className="text-[11px] text-ink-faint">—</span>
                  )}
                </td>
                <td className="py-3 px-3 text-right">
                  {c.access != null ? (
                    <div>
                      <div className="num text-[13px] text-ink">{c.access.toLocaleString("ja-JP")}</div>
                      <div className="text-[10px] mt-0.5"><YoY value={r.yoy.access} /></div>
                    </div>
                  ) : (
                    <span className="text-[11px] text-ink-faint">取得不可</span>
                  )}
                </td>
                <td className="py-3 px-3 text-right">
                  {c.cvr != null ? (
                    <div>
                      <div className="num text-[13px] text-ink">{(c.cvr * 100).toFixed(2)}%</div>
                      <div className="text-[10px] mt-0.5"><YoY value={r.yoy.cvr} /></div>
                    </div>
                  ) : (
                    <span className="text-[11px] text-ink-faint">—</span>
                  )}
                </td>
                <td className="py-3 px-3 text-right">
                  {c.avg_price != null ? (
                    <div>
                      <div className="num text-[13px] text-ink">{formatYen(c.avg_price)}<span className="text-[10px] text-ink-muted ml-0.5">円</span></div>
                      <div className="text-[10px] mt-0.5"><YoY value={r.yoy.avg_price} /></div>
                    </div>
                  ) : (
                    <span className="text-[11px] text-ink-faint">—</span>
                  )}
                </td>
                <td className="py-3 pl-3 pr-5 text-right">
                  <Link href={accent.href} className="text-[12px] font-semibold text-[var(--orange)] hover:underline whitespace-nowrap">
                    {CHANNEL_HREF_LABEL[c.key]} →
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="px-5 py-2.5 border-t border-[var(--rule)] bg-[var(--surface)]/30 text-[11px] text-ink-muted leading-snug">
        ※ 広告 = RPP + TDA + CPA の合算。アフィリのアクセスは楽天側で取得不可。その他はSEO・CRM・カテゴリ流入等を含む残差。
      </div>
    </div>
  );
}
