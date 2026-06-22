"use client";

import { Bar, BarChart, CartesianGrid, Cell, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CHART } from "./chartColors";

export type ComparisonRow = {
  name: string;       // 指標名（例: "売上(万円)"）
  a: number;          // A値
  b: number;          // B値
  unit?: string;      // 単位（例: "万円", "%"）
};

type Props = {
  data: ComparisonRow[];
  aLabel: string;             // 例: "今期 (2026-05)"
  bLabel: string;             // 例: "昨年 (2025-05)"
  aColor?: string;            // 既定: 紺
  bColor?: string;            // 既定: グレー
  height?: number;
};

export function ComparisonBarChart({
  data,
  aLabel,
  bLabel,
  aColor = CHART.navy,
  bColor = CHART.lastYearBar,
  height = 240,
}: Props) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 8 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} vertical={false} />
        <XAxis dataKey="name" tick={{ fontSize: 12, fill: CHART.ink, fontWeight: 600 }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fontSize: 10, fill: CHART.inkMuted }} axisLine={false} tickLine={false} width={36} />
        <Tooltip
          contentStyle={{ backgroundColor: CHART.paper, border: `1px solid ${CHART.rule}`, borderRadius: 6, fontSize: 12, padding: "6px 10px" }}
          formatter={(v: number, _name: string, props: { payload?: { unit?: string } }) => `${v.toLocaleString("ja-JP")} ${props?.payload?.unit ?? ""}`}
        />
        <Legend wrapperStyle={{ fontSize: 11, paddingTop: 4 }} iconType="square" />
        <Bar dataKey="b" name={bLabel} fill={bColor} radius={[4, 4, 0, 0]} maxBarSize={48}>
          {data.map((_, i) => <Cell key={i} />)}
        </Bar>
        <Bar dataKey="a" name={aLabel} fill={aColor} radius={[4, 4, 0, 0]} maxBarSize={48}>
          {data.map((_, i) => <Cell key={i} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
