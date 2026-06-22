"use client";

import {
  CartesianGrid,
  Customized,
  Legend,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DailyPoint, InventorySignal } from "@/lib/analysis/trend";
import type { EventOverlay } from "@/lib/analysis/eventOverlays";
import { formatJPY } from "@/lib/utils";

type FormatKind = "yen" | "number" | "percent";

const formatters: Record<FormatKind, (v: number) => string> = {
  yen: (v) => formatJPY(v),
  number: (v) => v.toLocaleString("ja-JP"),
  percent: (v) => `${v.toFixed(2)}%`,
};

type Props = {
  points: DailyPoint[];
  signals?: InventorySignal[];
  events?: EventOverlay[];
  yLabel?: string;
  format?: FormatKind;
  height?: number;
  highlightWorstDay?: boolean;
  latestDataDate?: string | null;   // YYYY-MM-DD 形式。これより後の日付は破線＋未集計帯
};

export function TrendChart({
  points,
  signals = [],
  events = [],
  yLabel = "売上",
  format = "yen",
  height = 280,
  highlightWorstDay = true,
  latestDataDate = null,
}: Props) {
  const fmt = formatters[format];

  // 原則A: latestDataDate より後の日付は「未集計」扱い
  // latestDataDate 未指定の場合は points 内の null 検出を fallback として使用
  const latest = latestDataDate ? latestDataDate.slice(0, 10) : null;
  const firstUntrackedIdx = points.findIndex((p) => {
    if (latest) return p.date.slice(0, 10) > latest;
    return p.thisYear == null;
  });
  const lastDataIdx = firstUntrackedIdx === -1 ? points.length - 1 : firstUntrackedIdx - 1;
  const lastDataDate = lastDataIdx >= 0 ? points[lastDataIdx].date.slice(5) : null;

  const data = points.map((p, i) => {
    const isFuture = firstUntrackedIdx !== -1 && i >= firstUntrackedIdx;
    return {
      date: p.date.slice(5),
      thisYear: isFuture ? null : p.thisYear,
      lastYear: p.lastYear,
      delta: !isFuture && p.thisYear != null && p.lastYear != null ? p.thisYear - p.lastYear : null,
      isFuture,
    };
  });
  const signalDates = new Set(signals.map((s) => s.date.slice(5)));

  // 最大悪化日 / 最大好調日（未到達除外）
  let worstDay: string | null = null;
  let worstDelta = 0;
  let bestDay: string | null = null;
  let bestDelta = 0;
  for (const d of data) {
    if (d.delta == null) continue;
    if (d.delta < worstDelta) {
      worstDelta = d.delta;
      worstDay = d.date;
    }
    if (d.delta > bestDelta) {
      bestDelta = d.delta;
      bestDay = d.date;
    }
  }
  if (!highlightWorstDay) {
    worstDay = null;
    bestDay = null;
  }

  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ left: 8, right: 16, top: 40, bottom: 8 }}>
        <CartesianGrid strokeDasharray="0" stroke="var(--rule)" vertical={false} />
        <XAxis
          dataKey="date"
          tick={(props: { x: number; y: number; payload: { value: string } }) => {
            const { x, y, payload } = props;
            const row = data.find((d) => d.date === payload.value);
            const isFuture = row?.isFuture ?? false;
            return (
              <text
                x={x}
                y={y + 12}
                fontSize={11}
                fill={isFuture ? "var(--ink-faint)" : "var(--ink-muted)"}
                textAnchor="middle"
              >
                {payload.value}
              </text>
            );
          }}
          axisLine={{ stroke: "var(--rule)" }}
          tickLine={false}
        />
        <YAxis
          tick={{ fontSize: 11, fill: "var(--ink-muted)" }}
          tickFormatter={fmt}
          width={70}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip
          formatter={(v: number) => fmt(v)}
          contentStyle={{
            backgroundColor: "var(--paper)",
            border: "1px solid var(--rule-strong)",
            borderRadius: 6,
            fontSize: 12,
            padding: "8px 10px",
          }}
          labelStyle={{ color: "var(--ink)", marginBottom: 4, fontWeight: 700 }}
        />
        <Legend
          wrapperStyle={{ fontSize: 12, color: "var(--ink-soft)", paddingTop: 8 }}
          iconType="plainline"
        />

        {/* 大差分期間（3日連続▲20%以上）の背景帯 — T-D2 */}
        {(() => {
          const periods: { x1: string; x2: string }[] = [];
          let runStart: string | null = null;
          let runLen = 0;
          for (let i = 0; i < data.length; i++) {
            const d = data[i];
            const isBad = d.thisYear != null && d.lastYear != null && d.lastYear > 0 && (d.thisYear - d.lastYear) / d.lastYear <= -0.20;
            if (isBad) {
              if (runStart == null) runStart = d.date;
              runLen++;
            } else {
              if (runLen >= 3 && runStart) periods.push({ x1: runStart, x2: data[i - 1].date });
              runStart = null;
              runLen = 0;
            }
          }
          if (runLen >= 3 && runStart) periods.push({ x1: runStart, x2: data[data.length - 1].date });
          return periods.map((p, i) => (
            <ReferenceArea
              key={`bad-${i}`}
              x1={p.x1}
              x2={p.x2}
              strokeOpacity={0}
              fill="var(--red)"
              fillOpacity={0.08}
              label={{
                value: "昨対▲20%超 期間",
                position: "insideBottomRight",
                fontSize: 10,
                fill: "var(--red-deep)",
                fontWeight: 700,
                offset: 4,
              }}
            />
          ));
        })()}

        {/* 楽天イベントの背景帯（マラソン・スーパーSALE）
            ラベルは下端配置にして、上端の「最大悪化/最大好調」と重ならないようにする */}
        {events.map((ev, i) => {
          const x1 = ev.start.slice(5);
          const x2 = ev.end.slice(5);
          if (!data.some((d) => d.date === x1) && !data.some((d) => d.date === x2)) return null;
          return (
            <ReferenceArea
              key={`ev-${i}`}
              x1={x1}
              x2={x2}
              strokeOpacity={0}
              fill={ev.color}
              fillOpacity={0.08}
              label={{
                value: ev.short,
                position: "insideBottom",
                fontSize: 10,
                fill: ev.color,
                fontWeight: 700,
                offset: 6,
              }}
            />
          );
        })}

        {/* 未到達日のグレーアウト帯 */}
        {firstUntrackedIdx !== -1 && (
          <ReferenceArea
            x1={data[firstUntrackedIdx].date}
            x2={data[data.length - 1].date}
            strokeOpacity={0}
            fill="var(--surface)"
            fillOpacity={0.55}
            label={{
              value: "未集計",
              position: "insideTop",
              fontSize: 11,
              fill: "var(--ink-muted)",
              fontWeight: 700,
              offset: 8,
            }}
          />
        )}

        {/* 最大悪化日（縦線 + 上部ラベル） */}
        {worstDay && (
          <ReferenceLine
            x={worstDay}
            stroke="var(--red)"
            strokeWidth={2}
            strokeDasharray="4 3"
            label={{
              value: `▼ 最大悪化 ${fmt(Math.abs(worstDelta))}`,
              position: "top",
              fontSize: 11,
              fill: "var(--red-deep)",
              fontWeight: 700,
              offset: 10,
            }}
          />
        )}

        {/* 最大好調日（差分の絶対値が悪化日の半分以上ある場合のみ・上部の少し下にラベル） */}
        {bestDay && Math.abs(bestDelta) > Math.abs(worstDelta) * 0.5 && (
          <ReferenceLine
            x={bestDay}
            stroke="var(--green)"
            strokeWidth={2}
            strokeDasharray="4 3"
            label={{
              value: `▲ 最大好調 +${fmt(bestDelta)}`,
              position: "top",
              fontSize: 11,
              fill: "var(--green-deep)",
              fontWeight: 700,
              offset: 26,
            }}
          />
        )}

        {/* データ最終日の縦線 */}
        {lastDataDate && firstUntrackedIdx !== -1 && (
          <ReferenceLine
            x={lastDataDate}
            stroke="var(--ink-faint)"
            strokeDasharray="2 2"
            strokeOpacity={0.8}
          />
        )}

        <Line
          type="monotone"
          dataKey="thisYear"
          name={`今期 ${yLabel}`}
          stroke="var(--navy)"
          strokeWidth={2.5}
          dot={(props: { cx?: number; cy?: number; payload?: { isFuture?: boolean } }) => {
            // 未来日のドットは描画しない
            if (!props.cx || !props.cy || props.payload?.isFuture) return <g />;
            return <g />;
          }}
          activeDot={{ r: 4, fill: "var(--orange)", stroke: "var(--paper)", strokeWidth: 2 }}
          connectNulls={false}
        />
        <Line
          type="monotone"
          dataKey="lastYear"
          name={`昨年 ${yLabel}`}
          stroke="var(--ink-faint)"
          strokeDasharray="4 4"
          strokeWidth={1.25}
          dot={false}
        />
        {Array.from(signalDates).map((d) => (
          <ReferenceLine
            key={d}
            x={d}
            stroke="var(--amber)"
            strokeDasharray="2 3"
            strokeOpacity={0.6}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}
