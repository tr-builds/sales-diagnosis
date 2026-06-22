"use client";

import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
  Cell,
} from "recharts";
import type { AffiliateDailyPoint } from "@/lib/analysis/affiliate";

type Props = {
  data: AffiliateDailyPoint[];
  height?: number;
};

export function AffiliateDailyChart({ data, height = 240 }: Props) {
  if (data.length === 0) {
    return <div className="text-[12px] text-ink-muted py-10 text-center">日次データがありません</div>;
  }

  // バズ日（その月の最大売上日）をハイライト
  const maxSales = Math.max(...data.map((d) => d.sales));
  const chartData = data.map((p) => ({
    day: p.day,
    sales: p.sales,
    orders: p.orders,
    isPeak: p.sales === maxSales && maxSales > 0,
  }));

  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--rule)" vertical={false} />
        <XAxis
          dataKey="day"
          tick={{ fontSize: 11, fill: "var(--ink-muted)" }}
          tickFormatter={(v) => `${v}`}
          interval="preserveStartEnd"
        />
        <YAxis
          yAxisId="sales"
          tick={{ fontSize: 11, fill: "var(--ink-muted)" }}
          tickFormatter={(v) => (v >= 10000 ? `${Math.round(v / 1000)}k` : `${v}`)}
        />
        <YAxis yAxisId="orders" orientation="right" tick={{ fontSize: 11, fill: "var(--ink-muted)" }} allowDecimals={false} />
        <Tooltip
          contentStyle={{ background: "var(--paper)", border: "1px solid var(--rule)", borderRadius: 6, fontSize: 12 }}
          formatter={(v: number, name: string) =>
            name === "売上"
              ? [`${v.toLocaleString("ja-JP")}円`, name]
              : [`${v.toLocaleString("ja-JP")}件`, name]
          }
          labelFormatter={(label) => `${label}日`}
        />
        <Bar yAxisId="sales" dataKey="sales" name="売上" radius={[2, 2, 0, 0]}>
          {chartData.map((d, i) => (
            <Cell key={i} fill={d.isPeak ? "var(--amber)" : "var(--navy)"} />
          ))}
        </Bar>
        <Line
          yAxisId="orders"
          type="monotone"
          dataKey="orders"
          name="注文"
          stroke="var(--orange)"
          strokeWidth={1.5}
          dot={false}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
