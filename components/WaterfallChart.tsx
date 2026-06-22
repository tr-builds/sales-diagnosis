"use client";

import { CHART } from "./charts/chartColors";
import {
  Bar,
  BarChart,
  Cell,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatYen } from "@/lib/utils";

type Step = {
  label: string;
  type: "base" | "delta" | "total";
  value: number;
  effect: number;
  base: number;
};

type Props = {
  lastYearSales: number;
  accessEffect: number;
  cvrEffect: number;
  priceEffect: number;
  thisYearSales: number;
};

/**
 * 横向き Waterfall（T-D1）
 * 「昨年売上」起点 → アクセス/CVR/客単価の各効果 → 「今期売上」終点
 * 各バーは金額＋矢印アイコン、信号色（緑=増・赤=減・紺=合計）
 */
export function WaterfallChart({
  lastYearSales,
  accessEffect,
  cvrEffect,
  priceEffect,
  thisYearSales,
}: Props) {
  let cursor = lastYearSales;
  const steps: Step[] = [
    { label: "昨年売上", base: 0, value: lastYearSales, effect: lastYearSales, type: "base" },
    (() => {
      const s = cursor; cursor += accessEffect;
      return { label: "アクセス影響", base: Math.min(s, cursor), value: Math.abs(accessEffect), effect: accessEffect, type: "delta" as const };
    })(),
    (() => {
      const s = cursor; cursor += cvrEffect;
      return { label: "CVR影響", base: Math.min(s, cursor), value: Math.abs(cvrEffect), effect: cvrEffect, type: "delta" as const };
    })(),
    (() => {
      const s = cursor; cursor += priceEffect;
      return { label: "客単価影響", base: Math.min(s, cursor), value: Math.abs(priceEffect), effect: priceEffect, type: "delta" as const };
    })(),
    { label: "今期売上", base: 0, value: thisYearSales, effect: thisYearSales, type: "total" },
  ];

  const colorOf = (s: Step) => {
    if (s.type === "base") return CHART.inkFaint;
    if (s.type === "total") return CHART.navy;
    return s.effect >= 0 ? CHART.green : CHART.red;
  };

  // 中央の3バー（delta）には上部矢印を表示する
  return (
    <ResponsiveContainer width="100%" height={300}>
      <BarChart data={steps} margin={{ top: 36, right: 16, left: 16, bottom: 24 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} vertical={false} />
        <XAxis
          dataKey="label"
          tick={{ fontSize: 12, fill: CHART.ink, fontWeight: 600 }}
          axisLine={{ stroke: CHART.ruleStrong }}
          tickLine={false}
        />
        <YAxis
          tick={{ fontSize: 11, fill: CHART.inkMuted }}
          tickFormatter={(v) => formatYen(v)}
          axisLine={false}
          tickLine={false}
          width={70}
        />
        <Tooltip
          formatter={(_v: number, _name: string, props: { payload?: Step }) => {
            const eff = props?.payload?.effect ?? 0;
            const sign = eff >= 0 ? "+" : "▲";
            return [`${sign}${formatYen(Math.abs(eff))}円`, props?.payload?.label ?? ""];
          }}
          contentStyle={{ backgroundColor: CHART.paper, border: `1px solid ${CHART.rule}`, borderRadius: 6, fontSize: 12, padding: "6px 10px" }}
          labelFormatter={() => ""}
        />
        <Bar dataKey="base" stackId="wf" fill="transparent" isAnimationActive={false} />
        <Bar dataKey="value" stackId="wf" radius={[6, 6, 0, 0]} isAnimationActive={false} barSize={56}>
          {steps.map((s, i) => (
            <Cell key={i} fill={colorOf(s)} />
          ))}
          <LabelList
            dataKey="effect"
            position="top"
            content={(props: {
              x?: number | string;
              y?: number | string;
              width?: number | string;
              value?: number | string;
              index?: number;
            }) => {
              const { x, y, width, value, index } = props;
              if (value == null || index == null) return null;
              const s = steps[index];
              if (!s) return null;
              const v = Number(value);
              const isDelta = s.type === "delta";
              const sign = isDelta ? (v >= 0 ? "▲" : "▼") : "";
              const color = isDelta ? (v >= 0 ? CHART.greenDeep : CHART.redDeep) : CHART.ink;
              const cx = Number(x) + Number(width) / 2;
              const cy = Number(y) - 10;
              return (
                <g>
                  {/* 矢印アイコン（delta のみ） */}
                  {isDelta && (
                    <text x={cx} y={cy - 14} textAnchor="middle" fontSize={14} fontWeight={700} fill={color}>
                      {sign}
                    </text>
                  )}
                  {/* 金額 */}
                  <text x={cx} y={cy} textAnchor="middle" fontSize={13} fontWeight={700} fill={color}>
                    {isDelta && v >= 0 ? "+" : ""}{isDelta && v < 0 ? "▲" : ""}
                    {formatYen(Math.abs(v))}円
                  </text>
                </g>
              );
            }}
          />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
