"use client";

import { ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, Legend, ReferenceLine } from "recharts";
import { CHART } from "./chartColors";
import type { OtherAdsDailyPoint } from "@/lib/analysis/otherAds";
import { formatYen } from "@/lib/utils";

type Props = {
  data: OtherAdsDailyPoint[];
  height?: number;
  targetRoasPct?: number;
};

/**
 * TDA/CPA の日次推移：左軸=売上（棒）、右軸=ROAS（折れ線）。
 * 何が良くて何が悪いかを「売上の大きい日 + ROAS の山谷」で素人にも見える形にする。
 */
export function OtherAdsDailyChart({ data, height = 220, targetRoasPct = 200 }: Props) {
  const chartData = data.map((p) => ({
    day: Number(p.date.slice(-2)),
    sales: Math.round(p.sales),
    cost: Math.round(p.cost),
    roas: p.roas != null ? Math.round(p.roas) : null,
  }));

  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} vertical={false} />
        <XAxis dataKey="day" tick={{ fontSize: 11, fill: CHART.inkMuted }} tickFormatter={(v) => `${v}日`} />
        <YAxis
          yAxisId="left"
          tick={{ fontSize: 10, fill: CHART.inkMuted }}
          tickFormatter={(v) => formatYen(v)}
          width={56}
        />
        <YAxis
          yAxisId="right"
          orientation="right"
          tick={{ fontSize: 10, fill: CHART.inkMuted }}
          tickFormatter={(v) => `${v}%`}
          width={42}
        />
        <Tooltip
          contentStyle={{ backgroundColor: CHART.paper, border: `1px solid ${CHART.rule}`, borderRadius: 6, fontSize: 11, padding: "6px 10px" }}
          formatter={(v: number | null, name: string) => {
            if (v == null) return ["—", name];
            if (name === "ROAS") return [`${v}%`, name];
            return [`¥${formatYen(v)}`, name];
          }}
          labelFormatter={(label) => `${label}日`}
        />
        <Legend wrapperStyle={{ fontSize: 11, paddingTop: 4 }} iconType="square" />
        <ReferenceLine yAxisId="right" y={targetRoasPct} stroke={CHART.amber} strokeDasharray="4 4" />
        <Bar yAxisId="left" dataKey="sales" name="売上" fill={CHART.navy} radius={[3, 3, 0, 0]} maxBarSize={24} />
        <Bar yAxisId="left" dataKey="cost" name="広告費" fill={CHART.lastYearBar} radius={[3, 3, 0, 0]} maxBarSize={24} />
        <Line yAxisId="right" type="monotone" dataKey="roas" name="ROAS" stroke={CHART.orange} strokeWidth={2} dot={{ r: 2 }} connectNulls={false} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
