import Link from "next/link";
import { PageHeader, SectionHeader } from "@/components/PageHeader";
import { KpiCard } from "@/components/KpiCard";
import { AiCommentBox } from "@/components/ui/AiCommentBox";
import { AiReportSections } from "@/components/ui/AiReportSections";
import { YoyChip } from "@/components/ui/YoyChip";
import { EventCompareWidget } from "@/components/EventCompareWidget";
import { getYearMonthsWithYoY } from "@/lib/analysis/store";
import { getMonthEventComparison, aggregateAsEvent } from "@/lib/analysis/eventsMonthly";
import { getEventsForMonth, findSameEventLastYear, getEventMetrics } from "@/lib/analysis/events";
import { buildEventCompareReport } from "@/lib/analysis/eventCommentary";
import { STORE_DISPLAY_NAME } from "@/lib/storeConfig";
import { cn, formatYen, formatYenFull } from "@/lib/utils";

type SearchParams = Promise<{ ym?: string }>;
const STORE_ID = 1;

const ratio = (a: number, b: number) => (b === 0 ? null : (a - b) / b);

export default async function EventsPage({ searchParams }: { searchParams: SearchParams }) {
  const { ym: ymParam } = await searchParams;
  const available = getYearMonthsWithYoY(STORE_ID);
  const targetYM = ymParam || available[0];
  if (!targetYM) return <div className="p-10">対象月がありません</div>;

  const { ym, lastYM, thisYear, lastYear } = getMonthEventComparison(STORE_ID, targetYM);
  const hasData = thisYear.events.length > 0 || lastYear.events.length > 0;

  // 04 マラソン・イベント対比用：当月の各イベントと昨年同イベントのペア
  const eventsRaw = getEventsForMonth(targetYM, ["marathon", "super_sale"]);
  const seenPeriod = new Set<string>();
  const dedupEvents = eventsRaw.filter((e) => {
    const key = `${e.category}__${e.start_at.slice(0, 10)}__${e.end_at.slice(0, 10)}`;
    if (seenPeriod.has(key)) return false;
    seenPeriod.add(key);
    return true;
  });
  const eventPairs = dedupEvents.map((ev) => {
    const prev = findSameEventLastYear(ev);
    return {
      current: { ev, m: getEventMetrics(STORE_ID, ev) },
      compareTo: prev ? { ev: prev, m: getEventMetrics(STORE_ID, prev) } : null,
    };
  });

  return (
    <>
      <PageHeader
        eyebrow={`Events · ${STORE_DISPLAY_NAME}`}
        title={`イベント ${ym.replace("-", "年")}月`}
        periodLabel={`${ym} vs ${lastYM}`}
        comparisonLabel="比較：前年同月（マラソン・スーパーSALE 合算）"
        right={
          <div className="flex gap-1.5">
            {available.map((m) => (
              <Link
                key={m}
                href={`/events?ym=${m}`}
                className={cn(
                  "px-3 py-1.5 text-[12px] num font-medium border rounded-md transition-colors",
                  m === targetYM
                    ? "bg-[var(--navy)] text-white border-[var(--navy)]"
                    : "bg-paper border-[var(--rule)] hover:bg-[var(--surface)]",
                )}
              >
                {m}
              </Link>
            ))}
          </div>
        }
      />

      <div className="px-8 py-8 space-y-10">
        {!hasData && (
          <div className="bg-paper border border-[var(--rule)] rounded-lg p-10 text-center text-[13px] text-ink-muted">
            {ym} と {lastYM} に対象イベント（マラソン・スーパーSALE）の実績がありません。
          </div>
        )}

        {hasData && (
          <>
            {/* 01 — 当月イベント合算KPI（ダッシュボードと同じトーン） */}
            <section>
              <SectionHeader
                eyebrow="01"
                title="当月イベント合算KPI（昨年同月との比較）"
                hint={`${ym} のマラソン・スーパーSALE 期間を合算。昨年同月（${lastYM}）の同イベントと比較。`}
              />
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <KpiCard
                  label="売上"
                  labelEn="Sales"
                  value={formatYen(thisYear.sales)}
                  unit="円"
                  yoy={ratio(thisYear.sales, lastYear.sales)}
                  prevValue={formatYenFull(lastYear.sales)}
                  icon="sales"
                />
                <KpiCard
                  label="アクセス"
                  labelEn="Access"
                  value={thisYear.access.toLocaleString("ja-JP")}
                  unit="人"
                  yoy={ratio(thisYear.access, lastYear.access)}
                  prevValue={`${lastYear.access.toLocaleString("ja-JP")} 人`}
                  icon="access"
                />
                <KpiCard
                  label="CVR (転換率)"
                  labelEn="Conversion"
                  value={(thisYear.cvr * 100).toFixed(2)}
                  unit="%"
                  yoy={ratio(thisYear.cvr, lastYear.cvr)}
                  prevValue={`${(lastYear.cvr * 100).toFixed(2)} %`}
                  icon="cvr"
                />
                <KpiCard
                  label="客単価"
                  labelEn="Avg. Spend"
                  value={formatYen(thisYear.avg_price)}
                  unit="円"
                  yoy={ratio(thisYear.avg_price, lastYear.avg_price)}
                  prevValue={formatYenFull(lastYear.avg_price)}
                  icon="avg_price"
                />
              </div>
            </section>

            {/* 02 — AI イベント分析リポート */}
            <section>
              <SectionHeader eyebrow="02" title="AI イベント分析リポート" hint="当月イベント合算の今年 vs 昨年同月を自動診断。寄与要因とネクストアクションを提示。" />
              {(() => {
                const a = aggregateAsEvent(thisYear, ym, `今年 ${ym} のイベント合算`);
                const b = aggregateAsEvent(lastYear, lastYM, `昨年 ${lastYM} のイベント合算`);
                const r = buildEventCompareReport(a.ev, a.m, b.ev, b.m);
                return (
                  <AiCommentBox tone={r.tone} title="AI イベント分析リポート" headline={r.headline}>
                    <AiReportSections sections={r.sections} />
                  </AiCommentBox>
                );
              })()}
            </section>

            {/* 03 — 今年 vs 昨年 イベント対比（1つの表に統合） */}
            <section>
              <SectionHeader
                eyebrow="03"
                title="今年 vs 昨年 イベント対比"
                hint={`当月イベント合算を 今年（${ym}）・昨年（${lastYM}）・昨対 の1表で比較。`}
              />
              <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
                <table className="w-full text-[14px]">
                  <thead>
                    <tr className="bg-[var(--surface)] text-ink-soft border-b-2 border-[var(--rule-strong)]">
                      <th className="py-2.5 pl-5 pr-3 text-left text-[12.5px] font-bold tracking-wide">指標</th>
                      <th className="py-2.5 px-3 text-right text-[12.5px] font-bold tracking-wide w-[180px]">今年（{ym}）</th>
                      <th className="py-2.5 px-3 text-right text-[12.5px] font-bold tracking-wide w-[180px]">昨年（{lastYM}）</th>
                      <th className="py-2.5 pl-3 pr-5 text-right text-[12.5px] font-bold tracking-wide w-[110px]">昨対</th>
                    </tr>
                  </thead>
                  <tbody className="[&>tr:nth-child(even)]:bg-[var(--surface)]/30">
                    <CmpRow label="売上" ty={`${formatYen(thisYear.sales)}円`} ly={`${formatYen(lastYear.sales)}円`} yoy={ratio(thisYear.sales, lastYear.sales)} bold />
                    <CmpRow label="アクセス" ty={`${thisYear.access.toLocaleString("ja-JP")}人`} ly={`${lastYear.access.toLocaleString("ja-JP")}人`} yoy={ratio(thisYear.access, lastYear.access)} />
                    <CmpRow label="CVR" ty={`${(thisYear.cvr * 100).toFixed(2)}%`} ly={`${(lastYear.cvr * 100).toFixed(2)}%`} yoy={ratio(thisYear.cvr, lastYear.cvr)} />
                    <CmpRow label="客単価" ty={`${formatYen(thisYear.avg_price)}円`} ly={`${formatYen(lastYear.avg_price)}円`} yoy={ratio(thisYear.avg_price, lastYear.avg_price)} />
                    <CmpRow label="注文件数（推定）" ty={`${thisYear.orders.toLocaleString("ja-JP")}件`} ly={`${lastYear.orders.toLocaleString("ja-JP")}件`} yoy={ratio(thisYear.orders, lastYear.orders)} />
                    <CmpRow label="対象イベント数" ty={`${thisYear.events.length}件`} ly={`${lastYear.events.length}件`} yoy={null} />
                    <CmpRow label="合計日数" ty={`${thisYear.days}日`} ly={`${lastYear.days}日`} yoy={null} />
                  </tbody>
                </table>
              </div>
            </section>

            {/* 04 — マラソン・イベント対比（旧ダッシュボード08を移植） */}
            {eventPairs.length > 0 && (
              <section>
                <SectionHeader
                  eyebrow="04"
                  title="マラソン・イベント対比"
                  hint="対象月のイベント期間（前半/後半マラソン等）と昨年同イベントを左右並列で比較。"
                />
                <EventCompareWidget pairs={eventPairs} />
              </section>
            )}
          </>
        )}
      </div>
    </>
  );
}

function CmpRow({ label, ty, ly, yoy, bold }: { label: string; ty: string; ly: string; yoy: number | null; bold?: boolean }) {
  return (
    <tr className="border-t border-[var(--rule)]">
      <td className="py-2.5 pl-5 pr-3 text-[14.5px] text-ink font-semibold">{label}</td>
      <td className={cn("py-2.5 px-3 text-right num", bold ? "text-[18px] font-bold text-ink" : "text-[15px] font-bold text-ink")}>{ty}</td>
      <td className="py-2.5 px-3 text-right num text-[14px] text-ink-muted">{ly}</td>
      <td className="py-2.5 pl-3 pr-5 text-right">
        <YoyChip value={yoy} variant="pill" />
      </td>
    </tr>
  );
}
