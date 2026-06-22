import Link from "next/link";
import { PageHeader, SectionHeader } from "@/components/PageHeader";
import { AiCommentBox } from "@/components/ui/AiCommentBox";
import { ChannelMemoBox } from "@/components/ui/ChannelMemoBox";
import {
  getPromotionsForMonth,
  dateRangeInMonth,
  categoryStyle,
  buildPromotionSummary,
  type PromotionItem,
} from "@/lib/analysis/promotions";
import { STORE_DISPLAY_NAME } from "@/lib/storeConfig";
import { cn } from "@/lib/utils";

type SearchParams = Promise<{ ym?: string }>;
const STORE_ID = 1;

function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function todayYM(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export default async function PromotionsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const targetYM = sp.ym || todayYM();
  const { events, coupons, daysInMonth } = getPromotionsForMonth(STORE_ID, targetYM);
  const summary = buildPromotionSummary(events, coupons);

  const dayLabels = Array.from({ length: daysInMonth }, (_, i) => i + 1);
  const todayD = new Date();
  const todayDay = (`${todayD.getFullYear()}-${String(todayD.getMonth() + 1).padStart(2, "0")}` === targetYM) ? todayD.getDate() : null;

  return (
    <>
      <PageHeader
        eyebrow={`Promotions · ${STORE_DISPLAY_NAME}`}
        title={`販促カレンダー ${targetYM.replace("-", "年")}月`}
        periodLabel={`${targetYM} (${events.length} イベント / ${coupons.length} クーポン)`}
        right={
          <div className="flex gap-1.5 items-center">
            <Link
              href={`/promotions?ym=${shiftMonth(targetYM, -1)}`}
              className="px-3 py-1.5 text-[12px] font-medium border border-[var(--rule)] rounded-md bg-paper hover:bg-[var(--surface)]"
            >◀ 前月</Link>
            <Link
              href={`/promotions?ym=${todayYM()}`}
              className={cn(
                "px-3 py-1.5 text-[12px] font-medium border rounded-md",
                targetYM === todayYM() ? "bg-[var(--navy)] text-white border-[var(--navy)]" : "bg-paper border-[var(--rule)] hover:bg-[var(--surface)]",
              )}
            >今月</Link>
            <Link
              href={`/promotions?ym=${shiftMonth(targetYM, 1)}`}
              className="px-3 py-1.5 text-[12px] font-medium border border-[var(--rule)] rounded-md bg-paper hover:bg-[var(--surface)]"
            >翌月 ▶</Link>
          </div>
        }
      />

      <div className="px-8 py-8 space-y-10">
        {/* 00 — AI 解説 */}
        <section>
          <AiCommentBox tone={summary.tone} headline={summary.headline}>
            <ul className="space-y-1.5">
              {summary.lines.map((l, i) => (
                <li key={i} className="flex gap-2">
                  <span className="shrink-0 mt-1.5 w-1 h-1 rounded-full bg-current opacity-50" />
                  <span dangerouslySetInnerHTML={{ __html: l.replace(/\*\*([^*]+)\*\*/g, '<strong class="text-ink font-bold">$1</strong>') }} />
                </li>
              ))}
            </ul>
          </AiCommentBox>
        </section>

        {/* 01 — タイムライン */}
        <section>
          <SectionHeader
            eyebrow="01"
            title="月内タイムライン"
            hint="横軸=日付（1〜末日）／上段=楽天イベント、下段=自店舗クーポン。重なりが視覚的に把握できます。"
          />
          {/* 凡例 */}
          <div className="flex items-center gap-3 mb-3 flex-wrap text-[11px]">
            {Object.entries({
              marathon: "マラソン",
              point_day: "5と0の日",
              wonderful_day: "ワンダフルデー",
              loyalty: "感謝デー",
            }).map(([key, label]) => {
              const sty = categoryStyle(key);
              return (
                <span key={key} className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-sm" style={{ background: sty.bg }} />
                  <span className="text-ink-muted">{label}</span>
                </span>
              );
            })}
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm" style={{ background: "var(--orange)" }} />
              <span className="text-ink-muted">クーポン</span>
            </span>
          </div>

          {/* タイムライン本体 */}
          <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
            {/* 日付ヘッダー */}
            <div className="flex border-b border-[var(--rule)] bg-[var(--surface)]/60">
              <div className="w-[180px] shrink-0 px-3 py-2 text-[11px] eyebrow font-bold text-ink-muted border-r border-[var(--rule)]">区分 / 項目</div>
              <div className="flex-1 grid" style={{ gridTemplateColumns: `repeat(${daysInMonth}, 1fr)` }}>
                {dayLabels.map((d) => (
                  <div
                    key={d}
                    className={cn(
                      "text-center text-[10px] py-2 border-r border-[var(--rule)] last:border-r-0",
                      todayDay === d ? "bg-[var(--orange-soft)] text-[var(--orange-dark)] font-bold" : "text-ink-muted",
                    )}
                  >{d}</div>
                ))}
              </div>
            </div>

            {/* イベント行 */}
            <TimelineGroup
              title="楽天市場 公式イベント"
              items={events}
              targetYM={targetYM}
              daysInMonth={daysInMonth}
              todayDay={todayDay}
            />
            {/* 仕切り */}
            <div className="h-px bg-[var(--rule)]" />
            {/* クーポン行 */}
            <TimelineGroup
              title="自店舗クーポン"
              items={coupons}
              targetYM={targetYM}
              daysInMonth={daysInMonth}
              todayDay={todayDay}
              forceColor="var(--orange)"
            />
          </div>
        </section>

        {/* 02 — クーポン明細表 */}
        {coupons.length > 0 && (
          <section>
            <SectionHeader eyebrow="02" title={`クーポン明細（${coupons.length}件）`} hint="利用率＝used / acquired。獲得して未使用のクーポンは「リマインドメルマガ」の余地。" />
            <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="bg-[var(--surface)]/80 text-ink-muted">
                    <th className="py-3 pl-5 pr-3 text-left eyebrow font-bold">クーポン名</th>
                    <th className="py-3 px-3 text-left eyebrow font-bold w-[160px]">期間</th>
                    <th className="py-3 px-3 text-right eyebrow font-bold w-[80px]">割引</th>
                    <th className="py-3 px-3 text-right eyebrow font-bold w-[80px]">獲得</th>
                    <th className="py-3 px-3 text-right eyebrow font-bold w-[80px]">利用</th>
                    <th className="py-3 pl-3 pr-5 text-right eyebrow font-bold w-[80px]">利用率</th>
                  </tr>
                </thead>
                <tbody>
                  {[...coupons].sort((a, b) => (b.used ?? -1) - (a.used ?? -1)).map((c) => {
                    const rate = c.acquired && c.acquired > 0 && c.used != null ? (c.used / c.acquired) * 100 : null;
                    return (
                      <tr key={c.id} className="border-t border-[var(--rule)]">
                        <td className="py-3 pl-5 pr-3 text-ink">{c.name}</td>
                        <td className="py-3 px-3 num text-[12px] text-ink-muted">{c.start.slice(5, 10).replace("-", "/")} 〜 {c.end.slice(5, 10).replace("-", "/")}</td>
                        <td className="py-3 px-3 text-right num text-[12px] font-bold">{c.discountText ?? "—"}</td>
                        <td className="py-3 px-3 text-right num text-[12px]">{c.acquired?.toLocaleString("ja-JP") ?? "—"}</td>
                        <td className="py-3 px-3 text-right num text-[12px]">{c.used?.toLocaleString("ja-JP") ?? "—"}</td>
                        <td className="py-3 pl-3 pr-5 text-right num text-[12px]">
                          {rate == null ? "—" : (
                            <span className={cn("font-bold", rate >= 50 ? "text-[var(--green-deep)]" : rate >= 20 ? "text-[var(--amber-deep)]" : "text-[var(--red-deep)]")}>
                              {rate.toFixed(1)}%
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* 03 — 店長メモ */}
        <section>
          <ChannelMemoBox channel="promotions" yearMonth={targetYM} placeholder="今月の販促の手応え・反省・次月への改善メモ（保存はチャネル×月で1件）" />
        </section>
      </div>
    </>
  );
}

function TimelineGroup({
  title, items, targetYM, daysInMonth, todayDay, forceColor,
}: {
  title: string; items: PromotionItem[]; targetYM: string; daysInMonth: number; todayDay: number | null; forceColor?: string;
}) {
  if (items.length === 0) {
    return (
      <div className="flex">
        <div className="w-[180px] shrink-0 px-3 py-3 text-[12px] font-semibold text-ink border-r border-[var(--rule)] bg-[var(--paper-warm)]/40">{title}</div>
        <div className="flex-1 px-4 py-3 text-[11px] text-ink-faint">該当なし</div>
      </div>
    );
  }
  return (
    <div className="flex">
      <div className="w-[180px] shrink-0 px-3 py-3 text-[12px] font-bold text-ink border-r border-[var(--rule)] bg-[var(--paper-warm)]/40 sticky top-0">
        {title}
        <div className="text-[10px] text-ink-muted mt-0.5 font-normal">{items.length} 件</div>
      </div>
      <div className="flex-1 relative">
        {/* 背景の日付グリッド */}
        <div className="absolute inset-0 grid pointer-events-none" style={{ gridTemplateColumns: `repeat(${daysInMonth}, 1fr)` }}>
          {Array.from({ length: daysInMonth }).map((_, i) => (
            <div
              key={i}
              className={cn(
                "border-r border-[var(--rule)]/60 last:border-r-0",
                todayDay === i + 1 ? "bg-[var(--orange-soft)]/30" : "",
              )}
            />
          ))}
        </div>
        {/* バー本体 */}
        <div className="relative py-2 space-y-1.5">
          {items.map((it) => {
            const { startDay, endDay } = dateRangeInMonth(targetYM, it.start, it.end, daysInMonth);
            const leftPct = ((startDay - 1) / daysInMonth) * 100;
            const widthPct = ((endDay - startDay + 1) / daysInMonth) * 100;
            const sty = forceColor ? { bg: forceColor, text: "var(--paper)", label: "" } : categoryStyle(it.category);
            return (
              <div
                key={`${it.kind}-${it.id}`}
                className="relative h-6"
              >
                <div
                  className="absolute top-0 h-6 rounded-md px-2 text-[11px] font-medium overflow-hidden whitespace-nowrap text-ellipsis shadow-sm flex items-center"
                  style={{
                    left: `${leftPct}%`,
                    width: `calc(${widthPct}% - 2px)`,
                    background: sty.bg,
                    color: sty.text,
                  }}
                  title={`${it.name}\n${it.start} 〜 ${it.end}${it.discountText ? `\n割引: ${it.discountText}` : ""}`}
                >
                  {it.discountText && <span className="mr-1 px-1 bg-white/25 rounded text-[10px] font-bold">{it.discountText}</span>}
                  <span className="truncate">{it.name}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
