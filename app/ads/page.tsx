import Link from "next/link";
import { PageHeader, SectionHeader } from "@/components/PageHeader";
import { KpiCard } from "@/components/KpiCard";
import { ProductCpcTable, KeywordCpcTable } from "@/components/CpcSettingsTable";
import { CollapsibleTable } from "@/components/ui/CollapsibleTable";
import { CollapsibleTableRows } from "@/components/ui/CollapsibleTableRows";
import { ChannelMemoBox } from "@/components/ui/ChannelMemoBox";
import { ThreePeriodTableHeader } from "@/components/ui/ThreePeriodTableHeader";
import { AiCommentBox } from "@/components/ui/AiCommentBox";
import { AiReportSections } from "@/components/ui/AiReportSections";
import { RoasDailyChart } from "@/components/charts/RoasDailyChart";
import {
  getRppCompares,
  getRppPeriodsWithYoY,
  getRppPeriodTotals,
  getRppDailySeriesForMonth,
  type RppItemCompare,
} from "@/lib/analysis/ads";
import {
  getLatestProductCpcSettings,
  getLatestKeywordCpcSettings,
  hasCpcSnapshots,
} from "@/lib/analysis/cpcSettings";
import { getOtherAdsMonthly, getOtherAdsDailyForMonth } from "@/lib/analysis/otherAds";
import { getTdaCampaignsForMonth } from "@/lib/analysis/tdaCampaign";
import { getKwProductCrossForMonth } from "@/lib/analysis/rppKeyword";
import { OtherAdsDailyChart } from "@/components/charts/OtherAdsDailyChart";
import { buildAdsSummary } from "@/lib/analysis/adsCommentary";
import { getEventsForMonth } from "@/lib/analysis/events";
import { STORE_DISPLAY_NAME } from "@/lib/storeConfig";
import { cn, formatYen, sanitizeProductName } from "@/lib/utils";

type SearchParams = Promise<{ period?: string; sort?: string }>;
const STORE_ID = 1;

const RPP_SORT_OPTS = [
  { key: "sales_desc", label: "広告売上の高い順（推奨）", cmp: (a: RppItemCompare, b: RppItemCompare) => (b.thisYear?.sales ?? 0) - (a.thisYear?.sales ?? 0) },
  { key: "yoy_sales_worst", label: "売上 昨対が悪い順", cmp: (a: RppItemCompare, b: RppItemCompare) => (a.yoySales ?? 0) - (b.yoySales ?? 0) },
  { key: "yoy_roas_worst", label: "ROAS 昨対が悪い順", cmp: (a: RppItemCompare, b: RppItemCompare) => (a.yoyRoas ?? 0) - (b.yoyRoas ?? 0) },
  { key: "roas_worst", label: "今期ROASが悪い順", cmp: (a: RppItemCompare, b: RppItemCompare) => (a.thisYear?.roas ?? 999999) - (b.thisYear?.roas ?? 999999) },
] as const;

export default async function AdsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const periods = getRppPeriodsWithYoY(STORE_ID);
  const targetPeriod = sp.period || periods[0];
  if (!targetPeriod) {
    return (
      <>
        <PageHeader title="広告実績データ準備中" periodLabel="—" />
        <div className="px-8 py-8 text-[13px] text-ink-muted">
          rpp_item の当年/前年データが両方揃うと、ここに広告分析が表示されます。
        </div>
      </>
    );
  }

  const targetYM = targetPeriod.slice(0, 7); // YYYY-MM
  const totals = getRppPeriodTotals(STORE_ID, targetPeriod);
  const prevPeriod = targetPeriod.replace(/^(\d{4})/, (_, y) => String(Number(y) - 1));
  const prevTotals = getRppPeriodTotals(STORE_ID, prevPeriod);
  const items = getRppCompares(STORE_ID, targetPeriod);
  const yoy = (a: number, b: number) => (b === 0 ? null : (a - b) / b);

  // T-AD-R2(c): ROAS 日次推移
  const roasDaily = getRppDailySeriesForMonth(STORE_ID, targetPeriod);

  // CPC設定（snapshot あれば表示）
  const productCpc = hasCpcSnapshots(STORE_ID) ? getLatestProductCpcSettings(STORE_ID, 60) : [];
  const keywordCpc = hasCpcSnapshots(STORE_ID) ? getLatestKeywordCpcSettings(STORE_ID, 60) : [];

  // その他広告 (TDA / CPA) + 日次推移
  const otherAds = getOtherAdsMonthly(STORE_ID, targetYM);
  const lastYearYM = targetYM.replace(/^(\d{4})/, (_, y) => String(Number(y) - 1));
  const prevOtherAds = getOtherAdsMonthly(STORE_ID, lastYearYM);
  const otherAdsDaily: Record<string, ReturnType<typeof getOtherAdsDailyForMonth>> = {};
  for (const a of otherAds) {
    otherAdsDaily[a.ad_type] = getOtherAdsDailyForMonth(STORE_ID, targetYM, a.ad_type);
  }
  // TDA キャンペーン別、KW × 商品
  const tdaCampaigns = getTdaCampaignsForMonth(STORE_ID, targetYM);
  // 今月 売上の出たキャンペーン（成果あり）と、売上ゼロ（広告費のみ・折りたたみ対象）に分割
  const tdaActive = tdaCampaigns.filter((c) => c.sales > 0);
  const tdaInactive = tdaCampaigns.filter((c) => c.sales <= 0);
  const tdaRow = (c: (typeof tdaCampaigns)[number]) => {
    const newPct = c.sales > 0 ? (c.new_sales / c.sales) * 100 : 0;
    return (
      <tr key={c.campaign_id} className="border-t border-[var(--rule)] hover:bg-[var(--paper-warm)]">
        <td className="py-3 pl-5 pr-3">
          <div className="text-ink font-medium text-[13px]">{c.campaign_name || "(無名)"}</div>
          <div className="num text-[10.5px] text-ink-muted">ID: {c.campaign_id}</div>
        </td>
        <td className="py-3 px-3 text-right num text-[12px]">{c.impressions.toLocaleString("ja-JP")}</td>
        <td className="py-3 px-3 text-right num text-[12px]">{c.clicks.toLocaleString("ja-JP")}</td>
        <td className="py-3 px-3 text-right num text-[12px]">{c.cpc != null ? `¥${c.cpc}` : "—"}</td>
        <td className="py-3 px-3 text-right num text-[12px]">¥{formatYen(c.cost)}</td>
        <td className="py-3 px-3 text-right num text-[12px]">{c.orders}</td>
        <td className="py-3 px-3 text-right num text-[13px] font-bold text-ink">¥{formatYen(c.sales)}</td>
        <td className="py-3 px-3 text-right num text-[11px] text-ink-muted">
          {newPct.toFixed(0)}% / {(100 - newPct).toFixed(0)}%
        </td>
        <td className="py-3 pl-3 pr-5 text-right num text-[12px]">
          {c.roas != null ? (
            <span className={cn("font-bold",
              c.roas >= 500 ? "text-[var(--green-deep)]" :
              c.roas < 200 ? "text-[var(--red-deep)]" : "text-ink",
            )}>{Math.round(c.roas)}%</span>
          ) : "—"}
        </td>
      </tr>
    );
  };
  const kwCross = getKwProductCrossForMonth(STORE_ID, targetYM, 30);

  // ソート（T-AD-R3 + T-AD-R5）
  const sortKey = sp.sort || RPP_SORT_OPTS[0].key;
  const sortOpt = RPP_SORT_OPTS.find((o) => o.key === sortKey) ?? RPP_SORT_OPTS[0];
  const sortedItems = [...items].sort(sortOpt.cmp);

  // AI サマリー（フレームワーク：結論/良悪/原因/個別指示）
  const adsSummary = buildAdsSummary(totals, prevTotals, items, targetYM);

  // イベント期間（ROAS チャート連動用、当月のマラソン/ポイントデー等）
  const monthEvents = getEventsForMonth(targetYM, ["marathon", "super_sale"]);

  // セクション番号
  let sec = 1;
  const nextSec = () => String(sec++).padStart(2, "0");
  const secKpi = nextSec();              // 01
  const secRpp = nextSec();              // 02
  const secOther = otherAds.length > 0 ? nextSec() : null;         // 03 (TDA/CPA)
  const secTdaCamp = tdaCampaigns.length > 0 ? nextSec() : null;   // 04 (TDA キャンペーン別)
  const secKwCross = kwCross.length > 0 ? nextSec() : null;        // 05 (KW × 商品)
  const secProductCpc = productCpc.length > 0 ? nextSec() : null;  // 06
  const secKwCpc = keywordCpc.length > 0 ? nextSec() : null;       // 07

  return (
    <>
      <PageHeader
        eyebrow={`Ads · ${STORE_DISPLAY_NAME}`}
        title={`広告分析 ${targetPeriod.slice(0, 7).replace("-", "年")}月`}
        periodLabel={`${targetPeriod.replaceAll("-", "/").slice(0, 10)}〜`}
        comparisonLabel="比較：前年同期"
        right={
          <div className="flex gap-1.5">
            {periods.map((p) => (
              <Link
                key={p}
                href={`/ads?period=${p}`}
                className={cn(
                  "px-3 py-1.5 text-[12px] num font-medium border rounded-md transition-colors",
                  p === targetPeriod ? "bg-[var(--navy)] text-white border-[var(--navy)]" : "bg-paper border-[var(--rule)] hover:bg-[var(--surface)]",
                )}
              >
                {p.slice(0, 7)}
              </Link>
            ))}
          </div>
        }
      />

      <div className="px-8 py-8 space-y-10">
        {/* 01 — 広告実績（最上部に配置・KPI 6項目 + 媒体別ぶら下げ） */}
        <section>
          <SectionHeader
            eyebrow={secKpi}
            title="広告実績（全媒体合算）"
            hint="広告経由の売上 / アクセス / CVR / ROAS / 広告費 / CPC を「全広告合算」で表示し、各KPIに媒体別（RPP / TDA / CPA）の内訳をぶら下げ。"
          />
          {(() => {
            // 全広告合算（RPP + TDA + CPA）
            const tdaCh = otherAds.find((a) => a.ad_type === "TDA");
            const cpaCh = otherAds.find((a) => a.ad_type === "CPA");
            const prevTdaCh = prevOtherAds.find((a) => a.ad_type === "TDA");
            const prevCpaCh = prevOtherAds.find((a) => a.ad_type === "CPA");

            const sumSales = totals.sales + (tdaCh?.sales ?? 0) + (cpaCh?.sales ?? 0);
            const sumCost = totals.cost + (tdaCh?.cost ?? 0) + (cpaCh?.cost ?? 0);
            const sumClicks = totals.clicks + (tdaCh?.clicks ?? 0); // CPA はクリック不明
            const sumOrders = totals.orders + (tdaCh?.orders ?? 0) + (cpaCh?.orders ?? 0);
            const sumPrevSales = prevTotals.sales + (prevTdaCh?.sales ?? 0) + (prevCpaCh?.sales ?? 0);
            const sumPrevCost = prevTotals.cost + (prevTdaCh?.cost ?? 0) + (prevCpaCh?.cost ?? 0);
            const sumPrevClicks = prevTotals.clicks + (prevTdaCh?.clicks ?? 0);
            const sumPrevOrders = prevTotals.orders + (prevTdaCh?.orders ?? 0) + (prevCpaCh?.orders ?? 0);
            const sumCvr = sumClicks > 0 ? (sumOrders / sumClicks) * 100 : 0;
            const sumRoas = sumCost > 0 ? (sumSales / sumCost) * 100 : 0;
            const sumCpc = sumClicks > 0 ? sumCost / sumClicks : 0;
            const prevCvr = sumPrevClicks > 0 ? (sumPrevOrders / sumPrevClicks) * 100 : 0;
            const prevRoas = sumPrevCost > 0 ? (sumPrevSales / sumPrevCost) * 100 : 0;
            const prevCpc = sumPrevClicks > 0 ? sumPrevCost / sumPrevClicks : 0;

            // 媒体ごとの prev 計算ヘルパ
            const mkChannel = (
              key: string,
              label: string,
              cur: { sales: number; cost: number; clicks: number; orders: number; roas: number } | null,
              prev: { sales: number; cost: number; clicks: number; orders: number; roas: number } | null,
            ) => {
              if (!cur) return null;
              const buildMetrics = (x: { sales: number; cost: number; clicks: number; orders: number; roas: number }) => ({
                sales: x.sales,
                cost: x.cost,
                clicks: x.clicks,
                orders: x.orders,
                cvr: x.clicks > 0 ? (x.orders / x.clicks) * 100 : 0,
                roas: x.roas,
                cpc: x.clicks > 0 ? x.cost / x.clicks : 0,
              });
              return {
                key,
                label,
                ...buildMetrics(cur),
                prev: prev ? buildMetrics(prev) : null,
              };
            };

            const channels = [
              mkChannel("rpp", "RPP",
                { sales: totals.sales, cost: totals.cost, clicks: totals.clicks, orders: totals.orders, roas: totals.roas },
                { sales: prevTotals.sales, cost: prevTotals.cost, clicks: prevTotals.clicks, orders: prevTotals.orders, roas: prevTotals.roas },
              ),
              mkChannel("tda", "TDA",
                tdaCh ? { sales: tdaCh.sales, cost: tdaCh.cost, clicks: tdaCh.clicks, orders: tdaCh.orders ?? 0, roas: tdaCh.roas } : null,
                prevTdaCh ? { sales: prevTdaCh.sales, cost: prevTdaCh.cost, clicks: prevTdaCh.clicks, orders: prevTdaCh.orders ?? 0, roas: prevTdaCh.roas } : null,
              ),
              mkChannel("cpa", "CPA",
                cpaCh ? { sales: cpaCh.sales, cost: cpaCh.cost, clicks: cpaCh.clicks, orders: cpaCh.orders ?? 0, roas: cpaCh.roas } : null,
                prevCpaCh ? { sales: prevCpaCh.sales, cost: prevCpaCh.cost, clicks: prevCpaCh.clicks, orders: prevCpaCh.orders ?? 0, roas: prevCpaCh.roas } : null,
              ),
            ].filter(Boolean) as Array<{
              key: string; label: string;
              sales: number; cost: number; clicks: number; orders: number;
              cvr: number; roas: number; cpc: number;
              prev: { sales: number; cost: number; clicks: number; orders: number; cvr: number; roas: number; cpc: number } | null;
            }>;

            const DOT: Record<string, string> = {
              rpp: "bg-[var(--blue)]",
              tda: "bg-[var(--orange)]",
              cpa: "bg-[var(--green)]",
            };

            // 媒体別ぶら下げ行（昨対付き）
            const Drilldown = ({ pick, formatter, getTotal, showShare = true }: {
              pick: (c: typeof channels[number]) => { cur: number; prev: number | null };
              formatter: (v: number) => string;
              getTotal: () => number;
              showShare?: boolean;
            }) => {
              const total = getTotal();
              return (
                <div className="bg-[var(--paper-warm)]/40">
                  <div className="px-3 py-1.5 text-[10px] eyebrow text-ink-muted font-bold border-t border-[var(--rule)]">媒体別 内訳（昨対付き）</div>
                  {channels.map((c) => {
                    const { cur, prev } = pick(c);
                    const share = total > 0 ? (cur / total) * 100 : 0;
                    const yoyVal = prev != null && prev !== 0 ? (cur - prev) / prev : null;
                    return (
                      <div key={c.key} className="px-4 py-2 border-t border-[var(--rule)]">
                        <div className="flex items-center justify-between mb-0.5">
                          <div className="flex items-center gap-2">
                            <span className={cn("inline-block w-2.5 h-2.5 rounded-full", DOT[c.key] ?? "bg-[var(--ink-faint)]")} />
                            <span className="text-[12.5px] font-bold text-ink-soft">{c.label}</span>
                          </div>
                          {showShare && total > 0 && (
                            <span className="num text-[10.5px] text-ink-muted">構成比 {share.toFixed(0)}%</span>
                          )}
                        </div>
                        <div className="flex items-baseline justify-between gap-2 min-w-0">
                          <div className="flex items-baseline gap-2 min-w-0 flex-1">
                            <span className="num text-[15px] font-bold text-ink truncate">{formatter(cur)}</span>
                            {prev != null && prev > 0 ? (
                              <span className="num text-[10.5px] text-ink-muted whitespace-nowrap">昨年 {formatter(prev)}</span>
                            ) : null}
                          </div>
                          {yoyVal != null ? (
                            <span className={cn(
                              "shrink-0 num text-[10.5px] font-bold px-1.5 py-0.5 rounded",
                              yoyVal >= 0 ? "bg-[var(--green-soft)] text-[var(--green-deep)]" : "bg-[var(--red-soft)] text-[var(--red-deep)]",
                            )}>
                              {yoyVal >= 0 ? "+" : "▲"}{Math.abs(yoyVal * 100).toFixed(0)}%
                            </span>
                          ) : (
                            <span className="shrink-0 text-ink-faint text-[10px] num">昨年実績なし</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            };

            return (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {/* 1. 広告系売上 */}
                <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
                  <div className="p-5">
                    <KpiCard label="広告系売上" labelEn="Sales" value={formatYen(sumSales)} unit="円" yoy={yoy(sumSales, sumPrevSales)} prevValue={`昨年 ¥${formatYen(sumPrevSales)}`} icon="sales" />
                  </div>
                  <Drilldown pick={(c) => ({ cur: c.sales, prev: c.prev?.sales ?? null })} formatter={(v) => `¥${formatYen(v)}`} getTotal={() => sumSales} />
                </div>
                {/* 2. アクセス（クリック） */}
                <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
                  <div className="p-5">
                    <KpiCard label="アクセス" labelEn="Clicks" value={sumClicks.toLocaleString("ja-JP")} unit="" yoy={yoy(sumClicks, sumPrevClicks)} prevValue={`昨年 ${sumPrevClicks.toLocaleString("ja-JP")}`} icon="access" />
                  </div>
                  <Drilldown pick={(c) => ({ cur: c.clicks, prev: c.prev?.clicks ?? null })} formatter={(v) => v.toLocaleString("ja-JP")} getTotal={() => sumClicks} />
                </div>
                {/* 3. CVR */}
                <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
                  <div className="p-5">
                    <KpiCard label="CVR (転換率)" labelEn="Conversion" value={sumCvr.toFixed(2)} unit="%" yoy={yoy(sumCvr, prevCvr)} prevValue={`昨年 ${prevCvr.toFixed(2)}%`} icon="cvr" />
                  </div>
                  <Drilldown pick={(c) => ({ cur: c.cvr, prev: c.prev?.cvr ?? null })} formatter={(v) => `${v.toFixed(2)}%`} getTotal={() => 0} showShare={false} />
                </div>
                {/* 4. ROAS */}
                <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
                  <div className="p-5">
                    <KpiCard label="ROAS（投資効率）" labelEn="Return" value={sumRoas.toFixed(0)} unit="%" yoy={yoy(sumRoas, prevRoas)} prevValue={`昨年 ${prevRoas.toFixed(0)}% ・ 200%以上が目安`} icon="cvr" />
                  </div>
                  <Drilldown pick={(c) => ({ cur: c.roas, prev: c.prev?.roas ?? null })} formatter={(v) => `${Math.round(v)}%`} getTotal={() => 0} showShare={false} />
                </div>
                {/* 5. 広告費 */}
                <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
                  <div className="p-5">
                    <KpiCard label="広告費" labelEn="Cost" value={formatYen(sumCost)} unit="円" yoy={yoy(sumCost, sumPrevCost)} prevValue={`昨年 ¥${formatYen(sumPrevCost)}`} icon="avg_price" />
                  </div>
                  <Drilldown pick={(c) => ({ cur: c.cost, prev: c.prev?.cost ?? null })} formatter={(v) => `¥${formatYen(v)}`} getTotal={() => sumCost} />
                </div>
                {/* 6. CPC */}
                <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
                  <div className="p-5">
                    <KpiCard label="CPC（クリック単価）" labelEn="Cost / Click" value={formatYen(sumCpc)} unit="円" yoy={yoy(sumCpc, prevCpc)} prevValue={`昨年 ¥${formatYen(prevCpc)}`} icon="avg_price" />
                  </div>
                  <Drilldown pick={(c) => ({ cur: c.cpc, prev: c.prev?.cpc ?? null })} formatter={(v) => `¥${formatYen(v)}`} getTotal={() => 0} showShare={false} />
                </div>
              </div>
            );
          })()}
        </section>

        {/* AI 広告分析リポート（KPI の次に配置） */}
        <section>
          <AiCommentBox tone={adsSummary.tone} title="AI 広告分析リポート（戦略指示）" headline={adsSummary.headline}>
            <AiReportSections sections={adsSummary.sections} />
          </AiCommentBox>
        </section>

        {/* ROAS 日次推移グラフ（イベント帯と昨対最大差分日コメント付き） */}
        <section>
          <SectionHeader
            eyebrow="—"
            title="ROAS 日次推移"
            hint="今期=実線・紺、昨年同月=破線・グレー、目安200%=破線・オレンジ。マラソン期間は背景帯。"
          />
          <div className="bg-paper border border-[var(--rule)] rounded-lg p-5">
            <RoasDailyChart data={roasDaily} events={monthEvents.map((e) => ({ start: e.start_at.slice(0, 10), end: e.end_at.slice(0, 10), label: e.event_name }))} />
            {(() => {
              const today = new Date().toISOString().slice(0, 10);
              const valid = roasDaily.filter((p) => p.curRoas != null && p.lyRoas != null && p.date <= today);
              if (valid.length === 0) return null;
              let maxDiff = 0;
              let maxDay = null as typeof valid[0] | null;
              for (const p of valid) {
                const diff = (p.curRoas ?? 0) - (p.lyRoas ?? 0);
                if (Math.abs(diff) > Math.abs(maxDiff)) { maxDiff = diff; maxDay = p; }
              }
              if (!maxDay || Math.abs(maxDiff) < 100) return null;
              const sign = maxDiff >= 0 ? "+" : "▲";
              const dayEvent = monthEvents.find((e) => maxDay!.date >= e.start_at.slice(0, 10) && maxDay!.date <= e.end_at.slice(0, 10));
              const reason = dayEvent ? `この日は **${dayEvent.event_name}** 期間中` : "イベント外の日";
              return (
                <div className="mt-3 pt-3 border-t border-[var(--rule)] text-[12px] text-ink-soft leading-relaxed">
                  <strong className="text-ink">📍 昨対 最大差分日：{maxDay.date.slice(5).replace("-", "/")}</strong>
                  （今期 {maxDay.curRoas?.toFixed(0)}% vs 昨年 {maxDay.lyRoas?.toFixed(0)}%、{sign}{Math.abs(maxDiff).toFixed(0)}pt）。
                  <span dangerouslySetInnerHTML={{ __html: reason.replace(/\*\*([^*]+)\*\*/g, '<strong class="text-ink font-bold">$1</strong>') }} />。
                  {maxDiff >= 0
                    ? "イベント特需 or 広告露出の好機を捉えた可能性。同条件の日次を次月以降も狙う価値あり。"
                    : "イベント期待値を下回り、出稿強度・キーワード相性 or 商品ページ訴求が弱い可能性。CPC/KW を見直し再現性を取り戻す。"}
                </div>
              );
            })()}
          </div>
        </section>

        {/* 02 — 商品別 RPP パフォーマンス（昨対）: 旧 04 から昇格・3段組ヘッダー・ソート・折りたたみ */}
        <section>
          <SectionHeader
            eyebrow={secRpp}
            title="商品別 RPP パフォーマンス（昨対）"
            hint={`今期 ${items.filter((i) => i.thisYear).length}件・昨年と並べて表示。3段組ヘッダー（今期 / 昨年 / 昨対）。`}
            right={
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-ink-muted">並び替え:</span>
                <div className="flex gap-1 flex-wrap">
                  {RPP_SORT_OPTS.map((o) => (
                    <Link
                      key={o.key}
                      href={`/ads?period=${targetPeriod}&sort=${o.key}`}
                      scroll={false}
                      className={cn(
                        "px-2.5 py-1 text-[11px] font-medium rounded-md border",
                        o.key === sortKey ? "bg-[var(--navy)] text-white border-[var(--navy)]" : "bg-paper border-[var(--rule)] text-ink-soft hover:bg-[var(--surface)]",
                      )}
                    >
                      {o.label}
                    </Link>
                  ))}
                </div>
              </div>
            }
          />
          {(() => {
            // 指標 × (2025, 2026, 前年差) のグループ化ヘッダー
            const metrics = [
              { key: "sales" as const, label: "売上", kind: "yen" as const },
              { key: "orders" as const, label: "件数", kind: "num" as const },
              { key: "clicks" as const, label: "アクセス", kind: "num" as const },
              { key: "cvr" as const, label: "CVR", kind: "pct" as const },
              { key: "roas" as const, label: "ROAS", kind: "roas" as const },
              { key: "cost" as const, label: "コスト", kind: "yen" as const },
              { key: "cpc" as const, label: "CPC", kind: "yen" as const },
            ];
            const lyYear = prevPeriod.slice(0, 4);
            const curYear = targetPeriod.slice(0, 4);
            const calcCpc = (cost: number | null | undefined, clicks: number | null | undefined): number | null => {
              if (cost == null || clicks == null || clicks === 0) return null;
              return Math.round(cost / clicks);
            };
            const getVal = (m: typeof metrics[number], r: NonNullable<RppItemCompare["thisYear"]> | null): number | null => {
              if (!r) return null;
              if (m.key === "cpc") return calcCpc(r.cost, r.clicks);
              const v = (r as unknown as Record<string, number | null>)[m.key];
              return v ?? null;
            };
            const fmt = (kind: typeof metrics[number]["kind"], v: number | null) => {
              if (v == null) return "—";
              if (kind === "yen") return `¥${formatYen(v)}`;
              if (kind === "pct") return `${v.toFixed(2)}%`;
              if (kind === "roas") return `${Math.round(v)}%`;
              return v.toLocaleString("ja-JP");
            };
            const fmtDiff = (kind: typeof metrics[number]["kind"], cur: number | null, prev: number | null) => {
              if (cur == null || prev == null) return null;
              const diff = cur - prev;
              return diff;
            };
            const diffKind = (kind: typeof metrics[number]["kind"]): "yen" | "num" | "pt" => {
              if (kind === "yen") return "yen";
              if (kind === "pct" || kind === "roas") return "pt";
              return "num";
            };
            const header = (
              <thead>
                <tr>
                  <th
                    rowSpan={2}
                    className="py-3 pl-5 pr-3 text-left eyebrow font-bold bg-[var(--surface)]/80 text-ink-muted border-b border-[var(--rule)] min-w-[280px]"
                  >管理番号 / 商品名</th>
                  {metrics.map((m, i) => (
                    <th
                      key={m.key}
                      colSpan={3}
                      className={cn(
                        "py-2 px-3 text-center text-[11px] font-bold border-b border-l border-[var(--rule)]",
                        i % 2 === 0 ? "bg-[var(--navy)] text-white" : "bg-[var(--blue-deep)] text-white",
                      )}
                    >{m.label}</th>
                  ))}
                </tr>
                <tr>
                  {metrics.flatMap((m) => [
                    <th key={`${m.key}-ly`} className="py-2 px-2 text-right text-[10.5px] font-semibold text-ink-muted bg-[var(--surface)]/40 border-b border-l border-[var(--rule)]">{lyYear}</th>,
                    <th key={`${m.key}-cur`} className="py-2 px-2 text-right text-[10.5px] font-semibold text-ink-muted bg-[var(--surface)]/40 border-b border-[var(--rule)]">{curYear}</th>,
                    <th key={`${m.key}-diff`} className="py-2 px-2 text-right text-[10.5px] font-semibold text-[var(--amber-deep)] bg-[var(--amber-soft)]/60 border-b border-[var(--rule)]">前年差</th>,
                  ])}
                </tr>
              </thead>
            );
            const renderRow = (it: RppItemCompare) => {
              const c = it.thisYear;
              const p = it.lastYear;
              return (
                <tr key={it.product_code} className="border-t border-[var(--rule)] hover:bg-[var(--paper-warm)]">
                  <td className="py-3 pl-5 pr-3 align-top">
                    <Link href={`/products/${encodeURIComponent(it.product_code)}?ym=${targetYM}`} className="block hover:text-[var(--orange)]">
                      <div className="num text-[11px] text-ink-muted font-bold">{it.product_code}</div>
                      <div className="line-clamp-2 max-w-[260px] text-ink font-medium text-[12.5px] leading-snug mt-0.5">
                        {sanitizeProductName(it.name) || "(商品名なし)"}
                      </div>
                    </Link>
                  </td>
                  {metrics.flatMap((m) => {
                    const cv = getVal(m, c ?? null);
                    const pv = getVal(m, p ?? null);
                    const diff = fmtDiff(m.kind, cv, pv);
                    const roasCls = m.key === "roas" && cv != null
                      ? cv >= 500 ? "font-bold text-[var(--green-deep)]" : cv < 200 ? "font-bold text-[var(--red-deep)]" : "font-bold text-ink"
                      : "";
                    return [
                      <td key={`${m.key}-ly`} className="py-3 px-2 text-right num text-[11.5px] text-ink-muted border-l border-[var(--rule)] whitespace-nowrap">{fmt(m.kind, pv)}</td>,
                      <td key={`${m.key}-cur`} className={cn("py-3 px-2 text-right num text-[12px] whitespace-nowrap", roasCls || "font-medium text-ink")}>{fmt(m.kind, cv)}</td>,
                      <td key={`${m.key}-diff`} className="py-3 px-2 text-right bg-[var(--amber-soft)]/20 whitespace-nowrap"><DiffCell value={diff} kind={diffKind(m.kind)} /></td>,
                    ];
                  })}
                </tr>
              );
            };
            const tableShell = (rows: RppItemCompare[]) => (
              <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-x-auto">
                <table className="w-full text-[13px]">
                  {header}
                  <tbody>{rows.map(renderRow)}</tbody>
                </table>
              </div>
            );
            return (
              <CollapsibleTable
                totalRows={sortedItems.length}
                visibleSection={tableShell(sortedItems.slice(0, 10))}
                fullSection={tableShell(sortedItems)}
              />
            );
          })()}
        </section>

        {/* 03 — その他広告（TDA / CPA）ストーリー型 */}
        {secOther && (() => {
          const totalCost = otherAds.reduce((s, a) => s + a.cost, 0);
          const totalSales = otherAds.reduce((s, a) => s + a.sales, 0);
          const totalRoas = totalCost > 0 ? (totalSales / totalCost) * 100 : 0;
          const bestAd = [...otherAds].sort((a, b) => b.roas - a.roas)[0];
          const tone = totalRoas >= 400 ? "good" : totalRoas >= 200 ? "info" : totalRoas >= 100 ? "warning" : "alert";
          const toneClass = {
            good: { bg: "bg-[var(--green-soft)]/60", border: "border-[var(--green)]/40", text: "text-[var(--green-deep)]", badge: "bg-[var(--green)] text-white", label: "好調" },
            info: { bg: "bg-[var(--blue-soft)]/60", border: "border-[var(--blue)]/40", text: "text-[var(--blue-deep)]", badge: "bg-[var(--blue)] text-white", label: "標準" },
            warning: { bg: "bg-[var(--amber-soft)]/60", border: "border-[var(--amber)]/40", text: "text-[var(--amber-deep)]", badge: "bg-[var(--amber)] text-white", label: "要観察" },
            alert: { bg: "bg-[var(--red-soft)]/60", border: "border-[var(--red)]/40", text: "text-[var(--red-deep)]", badge: "bg-[var(--red)] text-white", label: "要対策" },
          }[tone];
          return (
            <section>
              <SectionHeader
                eyebrow={secOther!}
                title="その他広告（TDA / CPA）"
                hint="TDA = 属性・行動ターゲティング広告。CPA = 効果保証型広告。RPP とは別枠でROASを並列確認。"
              />
              <div className="space-y-4">
                {/* 結論バナー */}
                <div className={cn("border rounded-lg p-5 flex items-start gap-4", toneClass.bg, toneClass.border)}>
                  <div className="shrink-0 flex flex-col items-center justify-center min-w-[120px] pr-4 border-r border-[var(--rule)]">
                    <div className={cn("text-[10px] font-bold tracking-wider px-2 py-0.5 rounded mb-2", toneClass.badge)}>{toneClass.label}</div>
                    <div className={cn("num text-[26px] font-bold leading-none", toneClass.text)}>
                      {Math.round(totalRoas)}%
                    </div>
                    <div className="text-[11px] text-ink-muted mt-1.5 num">ROAS 合計</div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[10px] eyebrow text-ink-muted mb-1">TDA + CPA 合計</div>
                    <p className="text-[14px] text-ink leading-relaxed">
                      広告費 <strong className="font-bold">¥{formatYen(totalCost)}</strong> に対し売上 <strong className="font-bold">¥{formatYen(totalSales)}</strong>。
                      {otherAds.length >= 2 && bestAd && (
                        <> 内訳では <strong className="font-bold">{bestAd.ad_type}</strong>（ROAS {bestAd.roas.toFixed(0)}%）が効率最大。</>
                      )}
                    </p>
                  </div>
                </div>

                {/* 個別カード + 日次推移グラフ */}
                <div className="space-y-4">
                  {otherAds.map((a) => {
                    const isBest = bestAd?.ad_type === a.ad_type && otherAds.length >= 2;
                    const daily = otherAdsDaily[a.ad_type] ?? [];
                    const hasDaily = daily.length > 0;
                    const peakDay = hasDaily ? daily.reduce((max, p) => p.sales > max.sales ? p : max, daily[0]) : null;
                    const fullName = a.ad_type === "TDA" ? "Targeting Display Ads（属性・行動ターゲティング広告）" : a.ad_type === "CPA" ? "Cost-per-Acquisition（効果保証型広告）" : a.ad_type;
                    const prev = prevOtherAds.find((p) => p.ad_type === a.ad_type);
                    const roasDiff = prev != null ? a.roas - prev.roas : null;
                    return (
                      <div key={a.ad_type} className={cn("bg-paper border rounded-lg p-5", isBest ? "border-ink/30 ring-1 ring-ink/15" : "border-[var(--rule)]")}>
                        {/* ヘッダ */}
                        <div className="flex items-start justify-between mb-4 pb-4 border-b border-[var(--rule)]">
                          <div>
                            <div className="eyebrow text-[var(--orange)]">{fullName}</div>
                            <div className="text-[20px] font-bold text-ink mt-0.5">{a.ad_type}</div>
                          </div>
                          <div className="flex items-center gap-2">
                            {isBest && <span className="text-[10px] font-bold tracking-wider px-2 py-0.5 rounded bg-ink text-paper">効率最大</span>}
                            <span className={cn(
                              "px-3 py-1 text-[13px] num font-bold rounded",
                              a.roas >= 500 ? "bg-[var(--green-soft)] text-[var(--green-deep)]" : a.roas >= 200 ? "bg-[var(--amber-soft)] text-[var(--amber-deep)]" : "bg-[var(--red-soft)] text-[var(--red-deep)]",
                            )}>ROAS {a.roas.toFixed(0)}%</span>
                            {roasDiff != null ? (
                              <span className={cn(
                                "px-2 py-1 text-[11px] num font-bold rounded whitespace-nowrap",
                                Math.abs(roasDiff) < 1 ? "bg-[var(--surface)] text-ink-muted" :
                                roasDiff >= 0 ? "bg-[var(--green-soft)] text-[var(--green-deep)]" : "bg-[var(--red-soft)] text-[var(--red-deep)]",
                              )}>
                                昨対 {Math.abs(roasDiff) < 1 ? "±0" : (roasDiff >= 0 ? "+" : "▲") + Math.round(Math.abs(roasDiff))}pt
                                <span className="text-ink-muted ml-1 font-normal">（昨年 {prev != null ? `${prev.roas.toFixed(0)}%` : "—"}）</span>
                              </span>
                            ) : (
                              <span className="px-2 py-1 text-[11px] num font-medium rounded bg-[var(--surface)] text-ink-faint">昨年実績なし</span>
                            )}
                          </div>
                        </div>

                        {/* メトリクス（横並び、余白詰める） */}
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
                          <Metric label="広告費" value={`¥${formatYen(a.cost)}`} curNum={a.cost} prev={prev?.cost ?? null} fmtPrev={(v) => `¥${formatYen(v)}`} />
                          <Metric label="売上" value={`¥${formatYen(a.sales)}`} bold curNum={a.sales} prev={prev?.sales ?? null} fmtPrev={(v) => `¥${formatYen(v)}`} />
                          {a.impressions > 0 ? (
                            <Metric label="表示" value={a.impressions.toLocaleString("ja-JP")} curNum={a.impressions} prev={prev?.impressions ?? null} fmtPrev={(v) => v.toLocaleString("ja-JP")} />
                          ) : null}
                          {a.clicks > 0 ? (
                            <Metric label="クリック" value={a.clicks.toLocaleString("ja-JP")} curNum={a.clicks} prev={prev?.clicks ?? null} fmtPrev={(v) => v.toLocaleString("ja-JP")} />
                          ) : null}
                          {a.clicks === 0 && a.impressions === 0 && (
                            <>
                              <Metric label="日次平均 広告費" value={hasDaily ? `¥${formatYen(a.cost / Math.max(1, daily.length))}` : "—"} curNum={a.cost} prev={prev?.cost ?? null} fmtPrev={(v) => `¥${formatYen(v / Math.max(1, daily.length))}`} />
                              <Metric label="日次平均 売上" value={hasDaily ? `¥${formatYen(a.sales / Math.max(1, daily.length))}` : "—"} curNum={a.sales} prev={prev?.sales ?? null} fmtPrev={(v) => `¥${formatYen(v / Math.max(1, daily.length))}`} />
                            </>
                          )}
                        </div>

                        {/* 日次推移グラフ */}
                        {hasDaily && (
                          <div>
                            <div className="text-[12px] font-bold text-ink mb-2">日次推移（売上=紺棒・広告費=グレー棒・ROAS=オレンジ線）</div>
                            <OtherAdsDailyChart data={daily} />
                            {peakDay && peakDay.sales > 0 && (
                              <div className="mt-3 pt-3 border-t border-[var(--rule)] text-[12px] text-ink-soft leading-relaxed">
                                📍 ピーク日：<strong className="text-ink font-bold">{peakDay.date.slice(5).replace("-", "/")}</strong>（売上 ¥{formatYen(peakDay.sales)} / 広告費 ¥{formatYen(peakDay.cost)} / ROAS {peakDay.roas?.toFixed(0) ?? "—"}%）。
                                {peakDay.roas != null && peakDay.roas >= 500
                                  ? " 効率最大の日。同条件（イベント・配信枠・KW相性）を継続できないか確認推奨。"
                                  : peakDay.roas != null && peakDay.roas < 200
                                    ? " 売上は出ているが ROAS が目安未満。配信先・入札を見直す余地あり。"
                                    : ""}
                              </div>
                            )}
                          </div>
                        )}
                        {!hasDaily && (
                          <div className="text-[11px] text-ink-faint">日次データが取得できていません。</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          );
        })()}

        {/* 04 — TDA キャンペーン別 ROAS（B-4） */}
        {secTdaCamp && (
          <section>
            <SectionHeader
              eyebrow={secTdaCamp}
              title={`TDA キャンペーン別パフォーマンス（売上あり ${tdaActive.length}件）`}
              hint={`TDA を「広告全体」ではなくキャンペーン単位で分解。ROAS の高い／低いキャンペーンを特定して予算配分を見直す起点に。${tdaInactive.length > 0 ? `売上ゼロ（広告費のみ・成果なし）の ${tdaInactive.length} 件は下部に折りたたみ。` : ""}`}
            />
            <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="bg-[var(--surface)]/80 text-ink-muted">
                    <th className="py-3 pl-5 pr-3 text-left eyebrow font-bold">キャンペーン</th>
                    <th className="py-3 px-3 text-right eyebrow font-bold w-[80px]">表示</th>
                    <th className="py-3 px-3 text-right eyebrow font-bold w-[80px]">クリック</th>
                    <th className="py-3 px-3 text-right eyebrow font-bold w-[80px]">CPC</th>
                    <th className="py-3 px-3 text-right eyebrow font-bold w-[100px]">広告費</th>
                    <th className="py-3 px-3 text-right eyebrow font-bold w-[80px]">件数</th>
                    <th className="py-3 px-3 text-right eyebrow font-bold w-[120px]">売上</th>
                    <th className="py-3 px-3 text-right eyebrow font-bold w-[80px]">新規/既存</th>
                    <th className="py-3 pl-3 pr-5 text-right eyebrow font-bold w-[80px]">ROAS</th>
                  </tr>
                </thead>
                <tbody>
                  {tdaActive.map(tdaRow)}
                  {tdaActive.length === 0 && (
                    <tr><td colSpan={9} className="text-center py-8 text-ink-muted text-[12px]">売上の出たキャンペーンはありません</td></tr>
                  )}
                  <CollapsibleTableRows count={tdaInactive.length} colSpan={9} noun="キャンペーン（売上ゼロ）" openLabel="売上ありだけ表示する ▲">
                    {tdaInactive.map(tdaRow)}
                  </CollapsibleTableRows>
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* 05 — KW × 商品 クロス分析（C-3）：売上降順 + TOP10 折りたたみ */}
        {secKwCross && (() => {
          const sortedBySales = [...kwCross].sort((a, b) => b.sales - a.sales);
          const headerJsx = (
            <thead>
              <tr className="bg-[var(--surface)]/80 text-ink-muted">
                <th className="py-3 pl-5 pr-3 text-left eyebrow font-bold">キーワード</th>
                <th className="py-3 px-3 text-left eyebrow font-bold w-[100px]">商品コード</th>
                <th className="py-3 px-3 text-right eyebrow font-bold w-[70px]">上限CPC</th>
                <th className="py-3 px-3 text-right eyebrow font-bold w-[70px]">クリック</th>
                <th className="py-3 px-3 text-right eyebrow font-bold w-[90px]">広告費</th>
                <th className="py-3 px-3 text-right eyebrow font-bold w-[90px]">売上</th>
                <th className="py-3 px-3 text-right eyebrow font-bold w-[60px]">件数</th>
                <th className="py-3 px-3 text-right eyebrow font-bold w-[60px]">CVR</th>
                <th className="py-3 pl-3 pr-5 text-right eyebrow font-bold w-[80px]">ROAS</th>
              </tr>
            </thead>
          );
          const renderRow = (r: typeof sortedBySales[number], i: number) => (
            <tr key={`${r.keyword}-${r.product_code}-${i}`} className="border-t border-[var(--rule)] hover:bg-[var(--paper-warm)]">
              <td className="py-3 pl-5 pr-3 text-ink text-[12.5px]">{r.keyword}</td>
              <td className="py-3 px-3">
                {r.product_code && (
                  <Link href={`/products/${encodeURIComponent(r.product_code)}?ym=${targetYM}`} className="num text-[12px] text-[var(--orange)] hover:underline">
                    {r.product_code}
                  </Link>
                )}
              </td>
              <td className="py-3 px-3 text-right num text-[12px]">{r.bid_price != null ? `¥${r.bid_price}` : "—"}</td>
              <td className="py-3 px-3 text-right num text-[12px]">{r.clicks.toLocaleString("ja-JP")}</td>
              <td className="py-3 px-3 text-right num text-[12px]">¥{formatYen(r.cost)}</td>
              <td className="py-3 px-3 text-right num text-[12px] font-bold text-ink">¥{formatYen(r.sales)}</td>
              <td className="py-3 px-3 text-right num text-[12px]">{r.orders}</td>
              <td className="py-3 px-3 text-right num text-[12px]">{r.cvr != null ? `${r.cvr.toFixed(1)}%` : "—"}</td>
              <td className="py-3 pl-3 pr-5 text-right num text-[12px]">
                {r.roas != null ? (
                  <span className={cn("font-bold",
                    r.roas >= 500 ? "text-[var(--green-deep)]" :
                    r.roas < 200 ? "text-[var(--red-deep)]" : "text-ink",
                  )}>{Math.round(r.roas)}%</span>
                ) : "—"}
              </td>
            </tr>
          );
          const shell = (rows: typeof sortedBySales) => (
            <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
              <table className="w-full text-[13px]">
                {headerJsx}
                <tbody>{rows.map(renderRow)}</tbody>
              </table>
            </div>
          );
          return (
            <section>
              <SectionHeader
                eyebrow={secKwCross}
                title={`KW × 商品 クロス分析（売上降順 / 計 ${sortedBySales.length}件）`}
                hint="同じKWでも商品によって ROAS が違う。低 ROAS の KW×商品 ペアを停止 or 入札下げで効率改善。商品コードクリックで個別ページへ。"
              />
              <CollapsibleTable
                totalRows={sortedBySales.length}
                defaultVisible={10}
                visibleSection={shell(sortedBySales.slice(0, 10))}
                fullSection={shell(sortedBySales)}
              />
            </section>
          );
        })()}

        {/* 06 — 商品ごとの入札と成果（CPC設定） */}
        {secProductCpc && (
          <section>
            <SectionHeader
              eyebrow={secProductCpc}
              title={`商品ごとの入札と成果（${productCpc.length}件）`}
              hint="現在の上限CPC設定 × 直近月の広告実績。ROASが200%未満は赤、500%以上は緑。直した方がいい順（ROAS悪い順）に並び替え可能。"
            />
            {(() => {
              const sortedFix = [...productCpc]
                .filter((r) => r.cost != null && r.cost > 500 && r.roas != null && r.roas > 0)
                .sort((a, b) => (a.roas ?? 0) - (b.roas ?? 0));
              const sortedBySales = [...productCpc].sort((a, b) => (b.sales ?? 0) - (a.sales ?? 0));
              const visible = sortedFix.slice(0, 10).length > 0 ? sortedFix.slice(0, 10) : sortedBySales.slice(0, 10);
              return (
                <CollapsibleTable
                  totalRows={productCpc.length}
                  visibleSection={<ProductCpcTable rows={visible} />}
                  fullSection={<ProductCpcTable rows={sortedBySales} />}
                />
              );
            })()}
          </section>
        )}

        {/* 05 — キーワードごとの入札と成果（CPC設定） */}
        {secKwCpc && (
          <section>
            <SectionHeader
              eyebrow={secKwCpc}
              title={`キーワードごとの入札と成果（${keywordCpc.length}件）`}
              hint="現在の入札単価 × 直近月のKW別実績。「ROAS悪化」のKWは停止 or 入札減を検討。"
            />
            {(() => {
              const sortedBySales = [...keywordCpc].sort((a, b) => (b.sales ?? 0) - (a.sales ?? 0));
              const visible = sortedBySales.slice(0, 10);
              return (
                <CollapsibleTable
                  totalRows={keywordCpc.length}
                  visibleSection={<KeywordCpcTable rows={visible} />}
                  fullSection={<KeywordCpcTable rows={sortedBySales} />}
                />
              );
            })()}
          </section>
        )}

        {/* 05 — 店長メモ */}
        <section>
          <ChannelMemoBox channel="ads" yearMonth={targetYM} />
        </section>
      </div>
    </>
  );
}

function Metric({ label, value, bold = false, prev, fmtPrev, curNum }: {
  label: string;
  value: string;
  bold?: boolean;
  prev?: number | null;
  fmtPrev?: (v: number) => string;
  curNum?: number;
}) {
  // YoY 計算（curNum 未指定なら value から推定不可なのでスキップ）
  let yoyText: string | null = null;
  let yoyCls = "";
  if (prev != null && prev > 0 && curNum != null) {
    const yoy = (curNum - prev) / prev;
    yoyText = `${yoy >= 0 ? "+" : "▲"}${Math.abs(yoy * 100).toFixed(0)}%`;
    yoyCls = yoy >= 0 ? "text-[var(--green-deep)]" : "text-[var(--red-deep)]";
  }
  return (
    <div>
      <div className="text-[11px] eyebrow text-ink-muted">{label}</div>
      <div className={cn("mt-0.5 num", bold ? "text-[14px] font-bold text-ink" : "text-[13px] font-medium text-ink-soft")}>{value}</div>
      {prev != null && fmtPrev && (
        <div className="text-[10.5px] num text-ink-muted mt-0.5 leading-tight">
          昨年 {fmtPrev(prev)}
          {yoyText && <span className={cn("ml-1 font-bold", yoyCls)}>{yoyText}</span>}
        </div>
      )}
    </div>
  );
}

function DiffCell({ value, kind }: { value: number | null; kind: "yen" | "num" | "pt" }) {
  if (value == null) return <span className="text-ink-faint num text-[11px]">—</span>;
  if (kind === "pt" && Math.abs(value) < 0.5) {
    return <span className="text-ink-muted num text-[11px] whitespace-nowrap">±0pt</span>;
  }
  if (value === 0) return <span className="text-ink-muted num text-[11px] whitespace-nowrap">±0</span>;
  const sign = value >= 0 ? "+" : "▲";
  const cls = value >= 0 ? "text-[var(--green-deep)]" : "text-[var(--red-deep)]";
  const abs = Math.abs(value);
  const text = kind === "yen" ? `¥${formatYen(Math.round(abs))}`
             : kind === "pt" ? `${Math.round(abs)}pt`
             : Math.round(abs).toLocaleString("ja-JP");
  return (
    <span className={cn("num text-[11.5px] font-bold whitespace-nowrap", cls)}>
      {sign}{text}
    </span>
  );
}

function YoYCell({ value }: { value: number | null }) {
  if (value == null) return <span className="text-ink-faint num text-[12px]">—</span>;
  const sign = value >= 0 ? "▲" : "▼";
  const cls = Math.abs(value) < 0.03
    ? "text-ink-muted"
    : value >= 0 ? "text-[var(--green-deep)]" : "text-[var(--red-deep)]";
  return (
    <span className={cn("num text-[12px] font-bold", cls)}>
      {sign}{Math.abs(value * 100).toFixed(1)}%
    </span>
  );
}
