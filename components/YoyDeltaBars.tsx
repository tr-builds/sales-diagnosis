"use client";

import { Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CHART } from "./charts/chartColors";

export type YoyDeltaItem = { name: string; code: string; delta: number };

/**
 * 昨対 売上差の発散バーチャート（上昇=緑/右、下落=赤/左）。
 * 各主力商品が前年同月から売上をどれだけ伸ばした/落としたかを一望する。
 */
export function YoyDeltaBars({ items }: { items: YoyDeltaItem[] }) {
  const data = [...items]
    .filter((it) => it.delta !== 0)
    .sort((a, b) => b.delta - a.delta) // 上に上昇、下に下落
    .map((it) => ({
      label: (it.name && it.name.length > 16 ? it.name.slice(0, 16) + "…" : it.name) || it.code,
      code: it.code,
      man: Math.round(it.delta / 10000), // 万円（軸・バー値）
      yen: it.delta,
    }));

  if (data.length === 0) {
    return <div className="text-[12px] text-ink-muted py-6 text-center">昨対の差がある商品がありません</div>;
  }
  const height = Math.max(200, data.length * 24 + 48);

  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ top: 8, right: 24, left: 8, bottom: 8 }}>
        <XAxis
          type="number"
          tick={{ fontSize: 10, fill: CHART.inkMuted }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v: number) => `${v > 0 ? "+" : ""}${v}万`}
        />
        <YAxis
          type="category"
          dataKey="label"
          width={188}
          tick={{ fontSize: 11, fill: CHART.ink }}
          axisLine={false}
          tickLine={false}
          interval={0}
        />
        <ReferenceLine x={0} stroke={CHART.ruleStrong} />
        <Tooltip
          cursor={{ fill: "rgba(0,0,0,0.04)" }}
          contentStyle={{ backgroundColor: CHART.paper, border: `1px solid ${CHART.grid}`, borderRadius: 6, fontSize: 12, padding: "6px 10px" }}
          formatter={(_v: number, _n: string, p: { payload?: { yen?: number } }) => {
            const yen = p?.payload?.yen ?? 0;
            return [`${yen >= 0 ? "+" : "▲"}${Math.abs(yen).toLocaleString("ja-JP")}円`, "昨対 売上差"];
          }}
        />
        <Bar dataKey="man" maxBarSize={18}>
          {data.map((d, i) => (
            <Cell key={i} fill={d.man >= 0 ? CHART.green : CHART.red} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
