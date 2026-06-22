"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { CHART } from "./charts/chartColors";
import type { ChannelCompare } from "@/lib/analysis/trend";
import { cn, formatYen, formatYenFull } from "@/lib/utils";

const COLORS = {
  other: "var(--green)",
  ad: "var(--blue)",
  affiliate: "var(--purple)",
};

const LABELS = {
  other: "その他（SEO・CRM）",
  ad: "広告（RPP+TDA+CPA）",
  affiliate: "アフィリエイト",
};

export function ChannelSalesChart({ rows }: { rows: ChannelCompare[] }) {
  const overall = rows.find((r) => r.channel.key === "overall");
  const totalSales = overall?.channel.sales ?? 0;
  const channels = rows.filter((r) => r.channel.key !== "overall");

  const data = channels.map((r) => ({
    key: r.channel.key,
    name: LABELS[r.channel.key as keyof typeof LABELS] || r.channel.label,
    value: r.channel.sales,
    yoy: r.yoy.sales,
    fill: COLORS[r.channel.key as keyof typeof COLORS],
  }));

  // 最大悪化チャネルを特定
  const worst = [...channels]
    .filter((c) => c.yoy.sales != null)
    .sort((a, b) => (a.yoy.sales ?? 0) - (b.yoy.sales ?? 0))[0];
  const best = [...channels]
    .filter((c) => c.yoy.sales != null)
    .sort((a, b) => (b.yoy.sales ?? 0) - (a.yoy.sales ?? 0))[0];

  return (
    <div className="bg-paper border border-[var(--rule)] rounded-lg p-5">
      <div className="grid md:grid-cols-2 gap-6 items-center">
        {/* Pie */}
        <div className="relative w-full h-[220px]">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                dataKey="value"
                nameKey="name"
                innerRadius={62}
                outerRadius={92}
                paddingAngle={2}
                isAnimationActive={false}
              >
                {data.map((d, i) => (
                  <Cell key={i} fill={d.fill} stroke={CHART.paper} strokeWidth={2} />
                ))}
              </Pie>
              <Tooltip
                formatter={(v: number, _name: string, props: { payload?: { name?: string } }) => [formatYenFull(v), props.payload?.name ?? ""]}
                contentStyle={{ backgroundColor: CHART.paper, border: `1px solid ${CHART.rule}`, borderRadius: 6, fontSize: 12, padding: "8px 10px" }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <div className="text-[11px] text-ink-muted leading-none">店舗売上合計</div>
            <div className="num text-[20px] font-bold text-ink mt-1 leading-none whitespace-nowrap">
              {formatYen(totalSales)}<span className="text-[11px] text-ink-muted ml-0.5">円</span>
            </div>
            {overall?.yoy.sales != null && (
              <div className={cn("num text-[12px] font-bold mt-1.5", overall.yoy.sales >= 0 ? "text-green" : "text-red")}>
                {overall.yoy.sales >= 0 ? "▲" : "▼"} {Math.abs(overall.yoy.sales * 100).toFixed(1)}%
              </div>
            )}
          </div>
        </div>

        {/* Legend with values */}
        <div className="space-y-2">
          {data.map((d) => {
            const pct = totalSales > 0 ? (d.value / totalSales) * 100 : 0;
            const yoy = d.yoy;
            const yoyCls = yoy == null
              ? "text-ink-faint"
              : Math.abs(yoy) < 0.03
                ? "text-ink-muted"
                : yoy >= 0
                  ? "text-[var(--green-deep)]"
                  : "text-[var(--red-deep)]";
            const yoyText = yoy == null ? "—" : `${yoy >= 0 ? "▲" : "▼"}${Math.abs(yoy * 100).toFixed(1)}%`;
            return (
              <div key={d.key} className="flex items-center gap-3 py-1.5 border-b border-[var(--rule)] last:border-b-0">
                <span className="w-3 h-3 rounded-sm shrink-0" style={{ backgroundColor: d.fill }} />
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-bold text-ink">{d.name}</div>
                  <div className="text-[11px] text-ink-muted">構成比 {pct.toFixed(1)}%</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="num text-[16px] font-bold text-ink">{formatYen(d.value)}<span className="text-[10px] text-ink-muted ml-0.5">円</span></div>
                  <div className={cn("num text-[12px] font-bold", yoyCls)}>{yoyText}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* インサイト */}
      {worst && best && (
        <div className="mt-4 pt-4 border-t border-[var(--rule)] flex items-start gap-3">
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold tracking-wider bg-[var(--orange-soft)] text-[var(--orange-dark)] shrink-0">
            AI 解説
          </span>
          <p className="text-[13px] text-ink-soft leading-relaxed">
            {worst.yoy.sales != null && worst.yoy.sales < -0.03 ? (
              <>
                <strong className="text-[var(--red-deep)]">{LABELS[worst.channel.key as keyof typeof LABELS]}</strong> が昨対 <strong className="num">{worst.yoy.sales >= 0 ? "▲" : "▼"}{Math.abs(worst.yoy.sales * 100).toFixed(1)}%</strong> と最も悪化。
                {best.yoy.sales != null && best.yoy.sales > 0.05 && (
                  <> 一方 <strong className="text-[var(--green-deep)]">{LABELS[best.channel.key as keyof typeof LABELS]}</strong> は <strong className="num">▲{(best.yoy.sales * 100).toFixed(1)}%</strong> と好調で、 <strong>{LABELS[worst.channel.key as keyof typeof LABELS]} の改善</strong> が優先課題です。</>
                )}
              </>
            ) : best.yoy.sales != null && best.yoy.sales > 0.05 ? (
              <>全チャネル安定。<strong className="text-[var(--green-deep)]">{LABELS[best.channel.key as keyof typeof LABELS]}</strong> が <strong className="num">▲{(best.yoy.sales * 100).toFixed(1)}%</strong> と最も伸びています。</>
            ) : (
              <>大きな差異なし。全チャネル横這い。</>
            )}
          </p>
        </div>
      )}
    </div>
  );
}
