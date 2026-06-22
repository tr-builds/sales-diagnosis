"use client";

import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatYen } from "@/lib/utils";

type Props = {
  accessEffect: number;
  cvrEffect: number;
  priceEffect: number;
};

/**
 * 横バーチャート。バー右端と「+9,438円」ラベルが重ならないよう、
 * バーは中央軸を起点に左右へ伸ばし、ラベルは常にバーの「外側」に置く。
 */
export function ProductFactorChart({ accessEffect, cvrEffect, priceEffect }: Props) {
  const data = [
    { name: "アクセス", value: accessEffect },
    { name: "CVR", value: cvrEffect },
    { name: "客単価", value: priceEffect },
  ];
  const max = Math.max(...data.map((d) => Math.abs(d.value)));
  // domain を 1.6 倍にしてラベルが必ず外に出るスペースを確保
  const domain = max * 1.6 || 1;

  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart
        data={data}
        layout="vertical"
        margin={{ top: 10, right: 36, left: 24, bottom: 24 }}
      >
        <XAxis
          type="number"
          domain={[-domain, domain]}
          tickFormatter={(v) => formatYen(v)}
          axisLine={false}
          tickLine={false}
          tick={{ fontSize: 11, fill: "var(--ink-muted)" }}
        />
        <YAxis
          type="category"
          dataKey="name"
          axisLine={false}
          tickLine={false}
          width={70}
          tick={{ fontSize: 14, fill: "var(--ink)", fontWeight: 700 }}
        />
        <Tooltip
          formatter={(v: number) => `${v >= 0 ? "+" : "▲"}${formatYen(Math.abs(v))}円`}
          contentStyle={{ backgroundColor: "var(--paper)", border: "1px solid var(--rule-strong)", borderRadius: 6, fontSize: 12, padding: "6px 10px" }}
          cursor={{ fill: "var(--surface)", fillOpacity: 0.4 }}
        />
        <Bar dataKey="value" radius={[0, 4, 4, 0]} isAnimationActive={false} barSize={32}>
          {data.map((d, i) => (
            <Cell key={i} fill={d.value >= 0 ? "var(--green)" : "var(--red)"} />
          ))}
          {/* 正値ラベル：バー右端の外側 + 緑deep（重ならない） */}
          <LabelList
            dataKey="value"
            position="right"
            offset={10}
            formatter={(v: unknown) => {
              const n = typeof v === "number" ? v : Number(v);
              return n >= 0 ? `+${formatYen(n)}円` : "";
            }}
            fill="var(--green-deep)"
            fontSize={13}
            fontWeight={700}
          />
          {/* 負値ラベル：バー左端の外側 + 赤deep（重ならない） */}
          <LabelList
            dataKey="value"
            position="left"
            offset={10}
            formatter={(v: unknown) => {
              const n = typeof v === "number" ? v : Number(v);
              return n < 0 ? `▲${formatYen(Math.abs(n))}円` : "";
            }}
            fill="var(--red-deep)"
            fontSize={13}
            fontWeight={700}
          />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
