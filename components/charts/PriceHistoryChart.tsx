"use client";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
} from "recharts";
import type { ProductPriceSnapshot } from "@/lib/analysis/priceHistory";

type Props = {
  data: ProductPriceSnapshot[];
  height?: number;
};

export function PriceHistoryChart({ data, height = 200 }: Props) {
  if (data.length === 0) {
    return <div className="text-[12px] text-ink-muted py-10 text-center">価格データがありません</div>;
  }

  // 昇順（古い→新しい）に整列して折れ線で表示
  const sorted = [...data].sort((a, b) => a.snapshot_date.localeCompare(b.snapshot_date));
  const chartData = sorted.map((p) => ({
    date: p.snapshot_date.slice(5), // MM-DD
    price: p.price,
  }));

  const prices = sorted.map((p) => p.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const changed = min !== max;
  const stroke = changed ? "var(--orange)" : "var(--navy)";

  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--rule)" vertical={false} />
        <XAxis
          dataKey="date"
          tick={{ fontSize: 11, fill: "var(--ink-muted)" }}
          interval="preserveStartEnd"
          minTickGap={24}
        />
        <YAxis
          tick={{ fontSize: 11, fill: "var(--ink-muted)" }}
          domain={["dataMin - 100", "dataMax + 100"]}
          tickFormatter={(v) => `${(v as number).toLocaleString("ja-JP")}`}
          width={56}
        />
        <Tooltip
          contentStyle={{ background: "var(--paper)", border: "1px solid var(--rule)", borderRadius: 6, fontSize: 12 }}
          formatter={(v: number) => [`${v.toLocaleString("ja-JP")}円`, "価格"]}
        />
        <Line
          type="stepAfter"
          dataKey="price"
          name="価格"
          stroke={stroke}
          strokeWidth={2}
          dot={{ r: 2 }}
          activeDot={{ r: 4 }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
