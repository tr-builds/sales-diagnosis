"use client";

import { LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, ReferenceLine, ReferenceArea, Legend } from "recharts";
import type { RppDailyPoint } from "@/lib/analysis/ads";

type EventBand = {
  start: string;  // YYYY-MM-DD
  end: string;
  label: string;
};

type Props = {
  data: RppDailyPoint[];
  events?: EventBand[];
  height?: number;
  targetRoasPct?: number; // 目安ライン（既定 200%）
};

export function RoasDailyChart({ data, events = [], height = 240, targetRoasPct = 200 }: Props) {
  const chartData = data.map((p) => ({
    day: Number(p.date.slice(-2)),
    cur: p.curRoas != null ? Math.round(p.curRoas) : null,
    ly: p.lyRoas != null ? Math.round(p.lyRoas) : null,
  }));
  const ymPrefix = data.length > 0 ? data[0].date.slice(0, 7) : "";
  const dayOf = (d: string) => Number(d.slice(8, 10));
  // 当月内に重なるイベントだけ表示
  const monthBands = events
    .filter((e) => e.start.startsWith(ymPrefix) || e.end.startsWith(ymPrefix))
    .map((e) => ({ ...e, x1: dayOf(e.start.startsWith(ymPrefix) ? e.start : `${ymPrefix}-01`), x2: dayOf(e.end.startsWith(ymPrefix) ? e.end : `${ymPrefix}-31`) }));

  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={chartData} margin={{ top: 30, right: 20, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--rule)" />
        <XAxis dataKey="day" tick={{ fontSize: 11, fill: "var(--ink-muted)" }} tickFormatter={(v) => `${v}日`} />
        <YAxis
          tick={{ fontSize: 11, fill: "var(--ink-muted)" }}
          tickFormatter={(v) => `${v}%`}
          domain={[0, "dataMax + 50"]}
        />
        {/* イベント期間の背景帯（マラソン等） */}
        {monthBands.map((b, i) => (
          <ReferenceArea
            key={`ev-${i}`}
            x1={b.x1}
            x2={b.x2}
            strokeOpacity={0}
            fill="var(--red)"
            fillOpacity={0.08}
            label={{
              value: b.label.slice(0, 8),
              position: "insideTop",
              fontSize: 10,
              fill: "var(--red-deep)",
              fontWeight: 700,
              offset: 8,
            }}
          />
        ))}
        <Tooltip
          contentStyle={{ background: "var(--paper)", border: "1px solid var(--rule)", borderRadius: 6, fontSize: 12 }}
          formatter={(v: number | null, name: string) => (v == null ? ["—", name] : [`${v.toLocaleString("ja-JP")}%`, name])}
          labelFormatter={(label) => `${label}日`}
        />
        <Legend wrapperStyle={{ fontSize: 11 }} />
        <ReferenceLine y={targetRoasPct} stroke="var(--amber-deep)" strokeDasharray="4 4" label={{ value: `目安 ${targetRoasPct}%`, fontSize: 10, fill: "var(--amber-deep)", position: "right" }} />
        <Line type="monotone" dataKey="cur" name="今期 ROAS" stroke="var(--navy)" strokeWidth={2.5} dot={{ r: 2 }} connectNulls={false} />
        <Line type="monotone" dataKey="ly" name="昨年同月 ROAS" stroke="var(--ink-faint)" strokeWidth={1.5} strokeDasharray="5 5" dot={false} connectNulls={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}
