"use client";

import { Bar, BarChart, CartesianGrid, Cell, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CHART } from "./charts/chartColors";

type Props = {
  thisYear: { sales: number; access: number; cvr: number; avg_price: number };
  lastYear: { sales: number; access: number; cvr: number; avg_price: number };
};

export function ProductYoYBars({ thisYear, lastYear }: Props) {
  // 単位を揃えるため、各指標を「百分率」相対値で表示
  const data = [
    { name: "売上", "今期": Math.round(thisYear.sales / 10000), "昨年": Math.round(lastYear.sales / 10000), unit: "万円" },
    { name: "アクセス", "今期": Math.round(thisYear.access / 100), "昨年": Math.round(lastYear.access / 100), unit: "百" },
    { name: "CVR", "今期": Number((thisYear.cvr * 100).toFixed(2)), "昨年": Number((lastYear.cvr * 100).toFixed(2)), unit: "%" },
    { name: "客単価", "今期": Math.round(thisYear.avg_price / 100), "昨年": Math.round(lastYear.avg_price / 100), unit: "百円" },
  ];
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 12, right: 8, left: 0, bottom: 8 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} vertical={false} />
        <XAxis dataKey="name" tick={{ fontSize: 12, fill: CHART.ink, fontWeight: 600 }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fontSize: 10, fill: CHART.inkMuted }} axisLine={false} tickLine={false} width={36} />
        <Tooltip
          contentStyle={{ backgroundColor: CHART.paper, border: `1px solid ${CHART.grid}`, borderRadius: 6, fontSize: 12, padding: "6px 10px" }}
          formatter={(v: number, _name: string, props: { payload?: { unit?: string } }) => `${v.toLocaleString("ja-JP")} ${props?.payload?.unit ?? ""}`}
        />
        <Legend wrapperStyle={{ fontSize: 11, paddingTop: 4 }} iconType="square" />
        <Bar dataKey="昨年" fill={CHART.lastYearBar} radius={[4, 4, 0, 0]} maxBarSize={36}>
          {data.map((_, i) => <Cell key={i} />)}
        </Bar>
        <Bar dataKey="今期" fill={CHART.navyDark} radius={[4, 4, 0, 0]} maxBarSize={36}>
          {data.map((_, i) => <Cell key={i} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
