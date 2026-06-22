"use client";

import Link from "next/link";
import { CHART } from "./charts/chartColors";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { cn, formatYen, formatYenFull } from "@/lib/utils";
import type { RakutenEvent, EventMetrics } from "@/lib/analysis/events";
import { buildEventCompareSummary } from "@/lib/analysis/eventCommentary";
import { EventMemoList } from "./events/EventMemoList";
import { AiCommentBox } from "./ui/AiCommentBox";

type EventPair = {
  current: { ev: RakutenEvent; m: EventMetrics };
  compareTo: { ev: RakutenEvent; m: EventMetrics } | null;
};

function yoy(a: number, b: number): number | null {
  if (b === 0) return null;
  return (a - b) / b;
}

function YoYBadge({ value }: { value: number | null }) {
  if (value == null) return <span className="text-[11px] text-ink-faint">—</span>;
  const isUp = value >= 0;
  const cls = isUp ? "bg-[var(--green-soft)] text-[var(--green-deep)]" : "bg-[var(--red-soft)] text-[var(--red-deep)]";
  const arrow = isUp ? "▲" : "▼";
  return (
    <span className={cn("inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[11px] font-bold num", cls)}>
      <span className="text-[9px]">{arrow}</span>
      {Math.abs(value * 100).toFixed(1)}<span className="text-[9px] opacity-70 ml-0.5">%</span>
    </span>
  );
}

/** イベントを「前半 / 後半」の順序に並べる */
function sortPair(pairs: EventPair[]): EventPair[] {
  return [...pairs].sort((a, b) => {
    const ad = new Date(a.current.ev.start_at.replace(" ", "T")).getTime();
    const bd = new Date(b.current.ev.start_at.replace(" ", "T")).getTime();
    return ad - bd;
  });
}

export function EventCompareWidget({ pairs }: { pairs: EventPair[] }) {
  if (pairs.length === 0) {
    return (
      <div className="bg-paper border border-[var(--rule)] rounded-lg p-5 text-[13px] text-ink-muted">
        対象月のイベント情報がありません。<code className="font-mono text-[12px] bg-[var(--surface)] px-1.5 py-0.5 rounded">npx tsx scripts/seed-events.ts</code> でイベントを登録してください。
      </div>
    );
  }
  const sorted = sortPair(pairs);

  return (
    <div className="space-y-6">
      <div className={cn("grid gap-4", sorted.length === 1 ? "md:grid-cols-1" : "md:grid-cols-2")}>
        {sorted.map(({ current, compareTo }, idx) => {
          const isMarathon = current.ev.category === "marathon";
          const isSale = current.ev.category === "super_sale";
          // 同月内のマラソンが複数あれば 前/後 を割り当て、それ以外（スーパーセール等）はカテゴリラベル
          const sideLabel = isSale ? "SALE" : (sorted.filter((s) => s.current.ev.category === "marathon").length > 1 && isMarathon ? (idx === 0 ? "前半" : "後半") : "開催");
          const sideShort = sideLabel === "前半" ? "前" : sideLabel === "後半" ? "後" : sideLabel === "SALE" ? "S" : "○";
          const c = current.m;
          const p = compareTo?.m;
          const accent = isSale ? "var(--red)" : (idx === 0 ? "var(--blue)" : "var(--purple)");
          const accentSoft = isSale ? "var(--red-soft)" : (idx === 0 ? "var(--blue-soft)" : "var(--purple-soft)");
          // バーチャートデータ（CVR追加）
          const chartData = [
            { metric: "売上(万円)", thisYear: Math.round(c.sales / 10000), lastYear: p ? Math.round(p.sales / 10000) : 0 },
            { metric: "アクセス(百)", thisYear: Math.round(c.access / 100), lastYear: p ? Math.round(p.access / 100) : 0 },
            { metric: "CVR(%)", thisYear: Number((c.cvr * 100).toFixed(2)), lastYear: p ? Number((p.cvr * 100).toFixed(2)) : 0 },
            { metric: "客単価(千円)", thisYear: Math.round(c.avg_price / 1000), lastYear: p ? Math.round(p.avg_price / 1000) : 0 },
          ];
          return (
            <div
              key={current.ev.id}
              className="bg-paper border-2 rounded-lg overflow-hidden"
              style={{ borderColor: accent }}
            >
              {/* Header */}
              <div className="px-5 py-3 flex items-center gap-3" style={{ backgroundColor: accentSoft }}>
                <span
                  className="inline-flex items-center justify-center w-8 h-8 rounded-full text-white text-[13px] font-bold"
                  style={{ backgroundColor: accent }}
                >
                  {sideShort}
                </span>
                <div>
                  <div className="text-[14px] font-bold text-ink">{current.ev.event_name}</div>
                  <div className="text-[11px] text-ink-muted num">
                    {current.ev.start_at.slice(0, 10)} 〜 {current.ev.end_at.slice(0, 10)}  ・  {c.days}日間
                  </div>
                </div>
              </div>

              {/* KPI（CVR追加） */}
              <div className="grid grid-cols-4 gap-2 px-4 py-4">
                <Stat label="売上" value={formatYen(c.sales)} unit="円" yoy={p ? yoy(c.sales, p.sales) : null} prev={p ? formatYenFull(p.sales) : null} />
                <Stat label="アクセス" value={c.access.toLocaleString("ja-JP")} unit="人" yoy={p ? yoy(c.access, p.access) : null} prev={p ? `${p.access.toLocaleString("ja-JP")}人` : null} />
                <Stat label="CVR" value={(c.cvr * 100).toFixed(2)} unit="%" yoy={p ? yoy(c.cvr, p.cvr) : null} prev={p ? `${(p.cvr * 100).toFixed(2)}%` : null} />
                <Stat label="客単価" value={formatYen(c.avg_price)} unit="円" yoy={p ? yoy(c.avg_price, p.avg_price) : null} prev={p ? formatYenFull(p.avg_price) : null} />
              </div>

              {/* 昨対バーチャート */}
              {p && (
                <div className="px-4 pb-4">
                  <div className="eyebrow mb-1.5">昨年同イベントとの比較</div>
                  <ResponsiveContainer width="100%" height={140}>
                    <BarChart data={chartData} margin={{ top: 10, right: 8, left: 0, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} vertical={false} />
                      <XAxis dataKey="metric" tick={{ fontSize: 11, fill: CHART.inkMuted }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 10, fill: CHART.inkMuted }} axisLine={false} tickLine={false} width={30} />
                      <Tooltip
                        contentStyle={{ backgroundColor: CHART.paper, border: `1px solid ${CHART.grid}`, borderRadius: 6, fontSize: 11, padding: "6px 8px" }}
                      />
                      <Legend wrapperStyle={{ fontSize: 10, paddingTop: 4 }} iconType="square" />
                      <Bar dataKey="lastYear" name="昨年" fill={CHART.lastYearBar} radius={[3, 3, 0, 0]} maxBarSize={32} />
                      <Bar dataKey="thisYear" name="今年" radius={[3, 3, 0, 0]} maxBarSize={32}>
                        {chartData.map((_, i) => (
                          <Cell key={i} fill={accent} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
              {!p && (
                <div className="px-5 pb-4 text-[11px] text-ink-faint">※ 比較対象（前年同イベント）が見つかりません</div>
              )}

              {/* AI 解説（昨対比較の自動分析） */}
              {compareTo && p && (() => {
                const sum = buildEventCompareSummary(current.ev, c, compareTo.ev, p);
                return (
                  <div className="px-4 pt-1 pb-3">
                    <AiCommentBox tone={sum.tone} title="AI 自動分析" headline={sum.headline} compact>
                      <ul className="space-y-1">
                        {sum.lines.map((l, i) => (
                          <li key={i} className="flex gap-2">
                            <span className="shrink-0 mt-1.5 w-1 h-1 rounded-full bg-current opacity-50" />
                            <span dangerouslySetInnerHTML={{ __html: l.replace(/\*\*([^*]+)\*\*/g, '<strong class="text-ink font-bold">$1</strong>') }} />
                          </li>
                        ))}
                      </ul>
                    </AiCommentBox>
                  </div>
                );
              })()}

              {/* 店長手動メモ（AI 解説に対する補足・実体験） */}
              <div className="px-4 pb-4">
                <EventMemoList eventId={current.ev.id} />
              </div>
            </div>
          );
        })}
      </div>
      <div className="text-right">
        <Link href="/events" className="text-[12px] font-semibold text-blue hover:underline">
          イベント比較画面で詳細を見る →
        </Link>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  unit,
  yoy,
  prev,
}: {
  label: string;
  value: string;
  unit: string;
  yoy: number | null;
  prev: string | null;
}) {
  return (
    <div className="bg-[var(--paper-warm)] border border-[var(--rule)] rounded-md px-3 py-2.5">
      <div className="flex items-center justify-between mb-1">
        <span className="text-[11px] text-ink-muted font-medium">{label}</span>
        <YoYBadge value={yoy} />
      </div>
      <div className="num text-[18px] font-bold text-ink leading-none">
        {value}<span className="text-[10px] text-ink-muted ml-0.5">{unit}</span>
      </div>
      {prev && <div className="num text-[10px] text-ink-faint mt-1">昨年 {prev}</div>}
    </div>
  );
}
