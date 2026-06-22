"use client";

import { Area, AreaChart, ResponsiveContainer, Tooltip } from "recharts";
import { CHART } from "./charts/chartColors";

type Props = {
  data: Array<{ x: string; thisYear: number | null; lastYear?: number | null }>;
  color?: "blue" | "green" | "red" | "amber";
  height?: number;
};

const COLORS = {
  blue: CHART.navy,
  green: CHART.greenDeep,
  red: CHART.redDeep,
  amber: CHART.amber,
};

export function Sparkline({ data, color = "blue", height = 56 }: Props) {
  const stroke = COLORS[color];
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 2, right: 0, left: 0, bottom: 2 }}>
        <defs>
          <linearGradient id={`spk-${color}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={stroke} stopOpacity={0.32} />
            <stop offset="100%" stopColor={stroke} stopOpacity={0} />
          </linearGradient>
        </defs>
        <Tooltip
          contentStyle={{
            backgroundColor: CHART.paper,
            border: `1px solid ${CHART.grid}`,
            borderRadius: 6,
            fontSize: 11,
            padding: "4px 8px",
          }}
          labelStyle={{ color: CHART.inkMuted, marginBottom: 2 }}
          formatter={(v: number) => v.toLocaleString("ja-JP")}
        />
        {data.some((d) => d.lastYear != null) && (
          <Area
            type="monotone"
            dataKey="lastYear"
            stroke={CHART.lastYearBar}
            strokeWidth={1}
            strokeDasharray="2 2"
            fill="transparent"
            dot={false}
            isAnimationActive={false}
          />
        )}
        <Area
          type="monotone"
          dataKey="thisYear"
          stroke={stroke}
          strokeWidth={1.75}
          fill={`url(#spk-${color})`}
          dot={false}
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
