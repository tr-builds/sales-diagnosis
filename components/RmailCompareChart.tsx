"use client";

import { Bar, BarChart, CartesianGrid, Cell, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CHART } from "./charts/chartColors";
import type { RmailMetrics } from "@/lib/analysis/channels";

type Props = {
  thisYear: RmailMetrics;
  lastYear: RmailMetrics;
  targetYM: string;
  lastYM: string;
};

export function RmailCompareChart({ thisYear, lastYear, targetYM, lastYM }: Props) {
  const data = [
    { name: "送信数(千通)", thisYear: Math.round(thisYear.sent / 1000), lastYear: Math.round(lastYear.sent / 1000), unit: "千通" },
    { name: "開封率(%)", thisYear: Number(thisYear.open_rate.toFixed(1)), lastYear: Number(lastYear.open_rate.toFixed(1)), unit: "%" },
    { name: "クリック数", thisYear: thisYear.clicks, lastYear: lastYear.clicks, unit: "回" },
    { name: "転換数", thisYear: thisYear.orders, lastYear: lastYear.orders, unit: "件" },
    { name: "売上(万円)", thisYear: Math.round(thisYear.sales / 10000), lastYear: Math.round(lastYear.sales / 10000), unit: "万円" },
  ];

  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 8 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} vertical={false} />
        <XAxis dataKey="name" tick={{ fontSize: 12, fill: CHART.ink, fontWeight: 600 }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fontSize: 10, fill: CHART.inkMuted }} axisLine={false} tickLine={false} width={36} />
        <Tooltip
          contentStyle={{ backgroundColor: CHART.paper, border: `1px solid ${CHART.rule}`, borderRadius: 6, fontSize: 12, padding: "6px 10px" }}
          formatter={(v: number, _name: string, props: { payload?: { unit?: string } }) => `${v.toLocaleString("ja-JP")} ${props?.payload?.unit ?? ""}`}
        />
        <Legend wrapperStyle={{ fontSize: 11, paddingTop: 4 }} iconType="square" />
        <Bar dataKey="lastYear" name={`昨年同月 (${lastYM})`} fill={CHART.lastYearBar} radius={[4, 4, 0, 0]} maxBarSize={48}>
          {data.map((_, i) => <Cell key={i} />)}
        </Bar>
        <Bar dataKey="thisYear" name={`今期 (${targetYM})`} fill={CHART.navy} radius={[4, 4, 0, 0]} maxBarSize={48}>
          {data.map((_, i) => <Cell key={i} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
