import Link from "next/link";
import { PageHeader, SectionHeader } from "@/components/PageHeader";
import { KpiCard } from "@/components/KpiCard";
import { AnalysisSummary } from "@/components/AnalysisSummary";
import { EventCompareWidget } from "@/components/EventCompareWidget";
import { WaterfallChart } from "@/components/WaterfallChart";
import { SalesDecompositionStory } from "@/components/SalesDecompositionStory";
import { CollapsibleTable } from "@/components/ui/CollapsibleTable";
import { TrendChart } from "@/components/TrendChart";
import { AiCommentBox } from "@/components/ui/AiCommentBox";
import { AiReportSections } from "@/components/ui/AiReportSections";
import { buildTrendCommentary } from "@/lib/analysis/trendCommentary";
import { buildDashboardReport } from "@/lib/analysis/dashboardReport";
import { formatJPY } from "@/lib/utils";
import { DailyComparisonTable } from "@/components/DailyComparisonTable";
import { DeclineConcentration } from "@/components/DeclineConcentration";
import { getStoreById, getYearMonthsWithYoY } from "@/lib/analysis/store";
import { STORE_DISPLAY_NAME } from "@/lib/storeConfig";
import {
  getOverallComparison,
  getContributionAnalysis,
  getDailyComparison,
} from "@/lib/analysis/overall";
import { getDailyTrend, getChannelComparisons } from "@/lib/analysis/trend";
import { generateSummary } from "@/lib/analysis/summary";
import { getEventsForMonth, findSameEventLastYear, getEventMetrics } from "@/lib/analysis/events";
import { getEventOverlays } from "@/lib/analysis/eventOverlays";
import { getNewRepeatMonthly, getProductNewRepeatRanking } from "@/lib/analysis/newRepeat";
import { ChannelSummaryTable } from "@/components/ChannelSummaryTable";
import { ChannelSalesChart } from "@/components/ChannelSalesChart";
import { getLatestDataDate } from "@/lib/data/availability";
import { formatYen, formatYenFull, formatPct, sanitizeProductName, cn } from "@/lib/utils";

type SearchParams = Promise<{ ym?: string; metric?: string; cmp?: string }>;
const STORE_ID = 1;

const METRICS = [
  { key: "sales", label: "売上", format: "yen" as const, formatFn: (v: number) => formatJPY(v) },
  { key: "access", label: "アクセス", format: "number" as const, formatFn: (v: number) => `${v.toLocaleString("ja-JP")} 人` },
  { key: "cvr", label: "CVR", format: "percent" as const, formatFn: (v: number) => `${v.toFixed(2)}%` },
  { key: "avg_price", label: "客単価", format: "yen" as const, formatFn: (v: number) => formatJPY(v) },
] as const;

export default async function HomePage({ searchParams }: { searchParams: SearchParams }) {
  const { ym: ymParam, metric: metricParam, cmp: cmpParam } = await searchParams;
  const store = getStoreById(STORE_ID);
  if (!store) return <div className="p-10">店舗データなし</div>;

  const available = getYearMonthsWithYoY(STORE_ID);
  const targetYM = ymParam || available[0];
  if (!targetYM) return <div className="p-10">昨対比較可能な年月データがありません</div>;

  const [y, m] = targetYM.split("-").map(Number);
  const pad = (n: number) => String(n).padStart(2, "0");
  const lastDay = new Date(y, m, 0).getDate();
  const start = `${y}-${pad(m)}-01`;
  const monthEnd = `${y}-${pad(m)}-${pad(lastDay)}`;
  const latestDataDate = getLatestDataDate(STORE_ID);
  // 比較モード: span=昨年同時期(当月は最新データ日まで揃える) / full=昨年同月(月末まで)。既定 span。
  const cmpMode: "span" | "full" = cmpParam === "full" ? "full" : "span";
  const incomplete = !!(latestDataDate && latestDataDate >= start && latestDataDate < monthEnd);
  const end = cmpMode === "span" && incomplete ? latestDataDate! : monthEnd;

  const overall = getOverallComparison(STORE_ID, start, end);
  const contribution = getContributionAnalysis(STORE_ID, targetYM);
  const dailyComparison = getDailyComparison(STORE_ID, start, end);
  const trendSales = getDailyTrend(STORE_ID, start, end, "sales");
  const trendAccess = getDailyTrend(STORE_ID, start, end, "access");
  const trendCvr = getDailyTrend(STORE_ID, start, end, "cvr");
  const trendPrice = getDailyTrend(STORE_ID, start, end, "avg_price");
  const eventOverlays = getEventOverlays(start, end);
  // メトリック切替（旧 /trend からの統合）
  const metricKey = (METRICS.find((m) => m.key === metricParam)?.key ?? "sales") as "sales" | "access" | "cvr" | "avg_price";
  const metricDef = METRICS.find((m) => m.key === metricKey)!;
  const currentTrend = { sales: trendSales, access: trendAccess, cvr: trendCvr, avg_price: trendPrice }[metricKey];
  // 急減アラート（未集計日除外）
  currentTrend.inventorySignals = currentTrend.inventorySignals.filter((s) => s.date.slice(0, 10) <= (latestDataDate ?? "9999-12-31"));
  const channels = getChannelComparisons(STORE_ID, start, end);
  const summary = generateSummary(STORE_ID, targetYM, overall, contribution, trendSales, channels);
  // 新規 vs リピート（旧 /trend から統合）
  const newRepeat = getNewRepeatMonthly(STORE_ID, targetYM);
  const newRepeatLY = getNewRepeatMonthly(STORE_ID, `${y - 1}-${String(m).padStart(2, "0")}`);
  const productRanking = getProductNewRepeatRanking(STORE_ID, targetYM);

  // ダッシュボード05はマラソン＋スーパーセールに限定し、同一期間の重複を排除
  const eventsRaw = getEventsForMonth(targetYM, ["marathon", "super_sale"]);
  const seenPeriod = new Set<string>();
  const events = eventsRaw.filter((e) => {
    const key = `${e.category}__${e.start_at.slice(0, 10)}__${e.end_at.slice(0, 10)}`;
    if (seenPeriod.has(key)) return false;
    seenPeriod.add(key);
    return true;
  });
  const eventPairs = events.map((ev) => {
    const prev = findSameEventLastYear(ev);
    return {
      current: { ev, m: getEventMetrics(STORE_ID, ev) },
      compareTo: prev ? { ev: prev, m: getEventMetrics(STORE_ID, prev) } : null,
    };
  });

  const sparkFrom = (pts: typeof trendSales.points) =>
    pts.map((p) => ({ x: p.date.slice(5), thisYear: p.thisYear, lastYear: p.lastYear }));

  return (
    <>
      <PageHeader
        eyebrow={`Dashboard · ${STORE_DISPLAY_NAME}`}
        title={`${targetYM.replace("-", "年")}月 ダッシュボード`}
        periodLabel={`${start.replaceAll("-", "/")} 〜 ${end.replaceAll("-", "/")}`}
        comparisonLabel={
          cmpMode === "span" && incomplete
            ? `比較：前年同時期（${start.slice(5).replace("-", "/")}〜${end.slice(5).replace("-", "/")} を昨年同日付と対比）`
            : "比較：前年同月"
        }
        right={
          <div className="flex items-center gap-3">
            <div className="flex gap-1.5" title="昨年との比較期間">
              {([["span", "同時期"], ["full", "月間"]] as const).map(([k, label]) => (
                <Link
                  key={k}
                  href={`/?ym=${targetYM}&cmp=${k}`}
                  title={k === "span" ? "当月は最新データ日まで、昨年も同じ日付範囲で比較（健康状態の把握向け）" : "月初〜月末で比較（昨年同月の月間値）"}
                  className={
                    "px-3 py-1.5 text-[12px] font-medium border rounded-md transition-colors " +
                    (cmpMode === k
                      ? "bg-[var(--navy)] text-white border-[var(--navy)]"
                      : "bg-paper border-[var(--rule)] hover:bg-[var(--surface)]")
                  }
                >
                  {label}
                </Link>
              ))}
            </div>
            <div className="flex gap-1.5">
              {available.map((ym) => (
                <Link
                  key={ym}
                  href={`/?ym=${ym}&cmp=${cmpMode}`}
                  className={
                    "px-3 py-1.5 text-[12px] num font-medium border rounded-md transition-colors " +
                    (ym === targetYM
                      ? "bg-[var(--blue)] text-white border-[var(--blue)]"
                      : "bg-paper border-[var(--rule)] hover:bg-[var(--surface)]")
                  }
                >
                  {ym}
                </Link>
              ))}
            </div>
          </div>
        }
      />

      <div className="px-8 py-8 space-y-10">
        {/* 00 — 売上状況（KPI 4枚 → 各KPI直下にチャネル別内訳 → 顧客構造） */}
        <section>
          <SectionHeader eyebrow="00" title="売上状況" hint="主要4指標を最上部に。各指標の直下にチャネル別内訳、最下段に新規/リピートの顧客構造。" />

          {/* 00-1: 主要4指標 KPI + 各KPI直下にチャネル別内訳 */}
          {(() => {
            const ch = (key: string) => channels.find((c) => c.channel.key === key);
            const adCh = ch("ad");
            const affCh = ch("affiliate");
            const seoCh = ch("other"); // 「その他（SEO・CRM 含む）」が残差

            const yoyText = (v: number | null) => v == null ? "—" : `${v >= 0 ? "▲" : "▼"}${Math.abs(v * 100).toFixed(1)}%`;
            const yoyCls = (v: number | null) => v == null ? "text-ink-faint" : Math.abs(v) < 0.03 ? "text-ink-muted" : v >= 0 ? "text-[var(--green-deep)]" : "text-[var(--red-deep)]";

            // ChannelMini: 各KPIカードの下にぶら下げる小カード（昨年値を同一行で並列表示）
            const ChannelMini = ({ label, value, unit, yoy, href, dot, prevValue }: { label: string; value: string; unit?: string; yoy: number | null; href: string; dot: string; prevValue?: string }) => (
              <Link href={href} className="block px-4 py-3 border-t border-[var(--rule)] hover:bg-[var(--paper-warm)] transition-colors">
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={cn("inline-block w-2.5 h-2.5 rounded-full shrink-0", dot)} />
                    <span className="text-[13px] font-bold text-ink-soft truncate">{label}</span>
                  </div>
                  <span className={cn("num text-[12px] font-bold shrink-0 ml-1", yoyCls(yoy))}>{yoyText(yoy)}</span>
                </div>
                <div className="flex items-baseline gap-2 min-w-0 flex-wrap">
                  <span className="num text-[18px] font-bold text-ink">
                    {value}{unit && <span className="text-[11px] text-ink-muted ml-0.5">{unit}</span>}
                  </span>
                  {prevValue && (
                    <span className="num text-[11px] text-ink-muted whitespace-nowrap ml-auto">{prevValue}</span>
                  )}
                </div>
              </Link>
            );

            const Notable = ({ label }: { label: string }) => (
              <div className="px-4 py-3 border-t border-[var(--rule)] text-[12px] text-ink-faint italic">
                {label}：取得不可
              </div>
            );

            return (
              <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
                {/* 売上カード */}
                <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
                  <div className="p-5 pb-3">
                    <KpiCard label="売上" labelEn="Sales" value={formatYen(overall.thisYear.sales)} unit="円" yoy={overall.yoy.sales} prevValue={formatYenFull(overall.lastYear.sales)} spark={sparkFrom(trendSales.points)} sparkColor={overall.yoy.sales != null && overall.yoy.sales >= 0 ? "blue" : "red"} icon="sales" />
                  </div>
                  <div className="bg-[var(--paper-warm)]/40">
                    <div className="px-3 py-1.5 text-[10px] eyebrow text-ink-muted font-bold border-t border-[var(--rule)]">チャネル別 内訳</div>
                    {seoCh && <ChannelMini label="SEO・その他（残差）" value={formatYen(seoCh.channel.sales)} unit="円" yoy={seoCh.yoy.sales} href="/seo" dot="bg-[var(--green)]" prevValue={`昨年 ${formatYen(seoCh.lastYear.sales)}円`} />}
                    {adCh && <ChannelMini label="広告（RPP+TDA+CPA）" value={formatYen(adCh.channel.sales)} unit="円" yoy={adCh.yoy.sales} href="/ads" dot="bg-[var(--blue)]" prevValue={`昨年 ${formatYen(adCh.lastYear.sales)}円`} />}
                    {affCh && <ChannelMini label="アフィリエイト" value={formatYen(affCh.channel.sales)} unit="円" yoy={affCh.yoy.sales} href="/affiliate" dot="bg-[var(--purple)]" prevValue={`昨年 ${formatYen(affCh.lastYear.sales)}円`} />}
                  </div>
                </div>

                {/* アクセスカード */}
                <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
                  <div className="p-5 pb-3">
                    <KpiCard label="アクセス" labelEn="Access" value={overall.thisYear.access.toLocaleString("ja-JP")} unit="人" yoy={overall.yoy.access} prevValue={`${overall.lastYear.access.toLocaleString("ja-JP")} 人`} spark={sparkFrom(trendAccess.points)} sparkColor={overall.yoy.access != null && overall.yoy.access >= 0 ? "green" : "red"} icon="access" />
                  </div>
                  <div className="bg-[var(--paper-warm)]/40">
                    <div className="px-3 py-1.5 text-[10px] eyebrow text-ink-muted font-bold border-t border-[var(--rule)]">チャネル別 内訳</div>
                    {seoCh && <ChannelMini label="SEO・その他（残差）" value={(seoCh.channel.access ?? 0).toLocaleString("ja-JP")} unit="人" yoy={seoCh.yoy.access} href="/seo" dot="bg-[var(--green)]" prevValue={`昨年 ${seoCh.lastYear.access?.toLocaleString("ja-JP") ?? "—"}人`} />}
                    {adCh && <ChannelMini label="広告（RPP+TDA+CPA）" value={(adCh.channel.access ?? 0).toLocaleString("ja-JP")} unit="人" yoy={adCh.yoy.access} href="/ads" dot="bg-[var(--blue)]" prevValue={`昨年 ${adCh.lastYear.access?.toLocaleString("ja-JP") ?? "—"}人`} />}
                    <Notable label="アフィリエイト アクセス" />
                  </div>
                </div>

                {/* CVRカード */}
                <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
                  <div className="p-5 pb-3">
                    <KpiCard label="CVR (転換率)" labelEn="Conversion" value={(overall.thisYear.cvr * 100).toFixed(2)} unit="%" yoy={overall.yoy.cvr} prevValue={`${(overall.lastYear.cvr * 100).toFixed(2)} %`} spark={sparkFrom(trendCvr.points)} sparkColor={overall.yoy.cvr != null && overall.yoy.cvr >= 0 ? "green" : "red"} icon="cvr" />
                  </div>
                  <div className="bg-[var(--paper-warm)]/40">
                    <div className="px-3 py-1.5 text-[10px] eyebrow text-ink-muted font-bold border-t border-[var(--rule)]">チャネル別 内訳</div>
                    {seoCh && <ChannelMini label="SEO・その他（残差）" value={seoCh.channel.cvr != null ? (seoCh.channel.cvr * 100).toFixed(2) : "—"} unit="%" yoy={seoCh.yoy.cvr} href="/seo" dot="bg-[var(--green)]" prevValue={seoCh.lastYear.cvr != null ? `昨年 ${(seoCh.lastYear.cvr * 100).toFixed(2)}%` : undefined} />}
                    {adCh && <ChannelMini label="広告（RPP+TDA+CPA）" value={(adCh.channel.cvr * 100).toFixed(2)} unit="%" yoy={adCh.yoy.cvr} href="/ads" dot="bg-[var(--blue)]" prevValue={adCh.lastYear.cvr != null ? `昨年 ${(adCh.lastYear.cvr * 100).toFixed(2)}%` : undefined} />}
                    <Notable label="アフィリエイト CVR" />
                  </div>
                </div>

                {/* 客単価カード */}
                <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
                  <div className="p-5 pb-3">
                    <KpiCard label="客単価" labelEn="Avg. Spend" value={formatYen(overall.thisYear.avg_price)} unit="円" yoy={overall.yoy.avg_price} prevValue={formatYenFull(overall.lastYear.avg_price)} spark={sparkFrom(trendPrice.points)} sparkColor={overall.yoy.avg_price != null && overall.yoy.avg_price >= 0 ? "amber" : "red"} icon="avg_price" />
                  </div>
                  <div className="bg-[var(--paper-warm)]/40">
                    <div className="px-3 py-1.5 text-[10px] eyebrow text-ink-muted font-bold border-t border-[var(--rule)]">チャネル別 内訳</div>
                    {seoCh && <ChannelMini label="SEO・その他（残差）" value={seoCh.channel.avg_price != null ? formatYen(seoCh.channel.avg_price) : "—"} unit="円" yoy={seoCh.yoy.avg_price} href="/seo" dot="bg-[var(--green)]" prevValue={seoCh.lastYear.avg_price != null ? `昨年 ${formatYen(seoCh.lastYear.avg_price)}円` : undefined} />}
                    {adCh && <ChannelMini label="広告（RPP+TDA+CPA）" value={formatYen(adCh.channel.avg_price)} unit="円" yoy={adCh.yoy.avg_price} href="/ads" dot="bg-[var(--blue)]" prevValue={adCh.lastYear.avg_price != null ? `昨年 ${formatYen(adCh.lastYear.avg_price)}円` : undefined} />}
                    <Notable label="アフィリエイト 客単価" />
                  </div>
                </div>
              </div>
            );
          })()}

          {/* 00-2: 顧客構造（新規 vs リピート 売上）— 最下段 */}
          {(newRepeat.new_sales + newRepeat.repeat_sales) > 0 && (() => {
            const lyNR = newRepeatLY.new_sales + newRepeatLY.repeat_sales;
            const hasLY = lyNR > 0;
            const newYoy = hasLY && newRepeatLY.new_sales > 0 ? (newRepeat.new_sales - newRepeatLY.new_sales) / newRepeatLY.new_sales : null;
            const repeatYoy = hasLY && newRepeatLY.repeat_sales > 0 ? (newRepeat.repeat_sales - newRepeatLY.repeat_sales) / newRepeatLY.repeat_sales : null;
            const yoyText = (v: number | null) => v == null ? "—" : `${v >= 0 ? "▲" : "▼"}${Math.abs(v * 100).toFixed(1)}%`;
            const yoyCls = (v: number | null) => v == null ? "text-ink-faint" : Math.abs(v) < 0.03 ? "text-ink-muted" : v >= 0 ? "text-[var(--green-deep)]" : "text-[var(--red-deep)]";
            return (
              <div className="mt-4">
                <div className="mb-2 text-[11px] eyebrow text-ink-muted font-bold">顧客構造（新規 vs リピート 売上）</div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-paper border border-[var(--rule)] rounded-lg p-5">
                    <div className="flex items-baseline justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="inline-block w-2 h-4 bg-[var(--orange)] rounded-sm" />
                        <span className="text-[13px] font-bold text-ink">新規顧客 売上</span>
                        <span className="text-[10px] eyebrow text-ink-muted">NEW</span>
                      </div>
                      <span className={cn("num text-[13px] font-bold", yoyCls(newYoy))}>{yoyText(newYoy)}</span>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <div className="num text-[28px] font-bold text-ink leading-none">{formatYen(newRepeat.new_sales)}</div>
                      <div className="text-[12px] text-ink-muted">円</div>
                    </div>
                    <div className="text-[11px] text-ink-muted mt-1.5">
                      昨年同期 {formatYen(newRepeatLY.new_sales)} 円 ・ 構成比 {newRepeat.new_ratio.toFixed(1)}%
                    </div>
                  </div>
                  <div className="bg-paper border border-[var(--rule)] rounded-lg p-5">
                    <div className="flex items-baseline justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="inline-block w-2 h-4 bg-[var(--navy)] rounded-sm" />
                        <span className="text-[13px] font-bold text-ink">リピート顧客 売上</span>
                        <span className="text-[10px] eyebrow text-ink-muted">REPEAT</span>
                      </div>
                      <span className={cn("num text-[13px] font-bold", yoyCls(repeatYoy))}>{yoyText(repeatYoy)}</span>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <div className="num text-[28px] font-bold text-ink leading-none">{formatYen(newRepeat.repeat_sales)}</div>
                      <div className="text-[12px] text-ink-muted">円</div>
                    </div>
                    <div className="text-[11px] text-ink-muted mt-1.5">
                      昨年同期 {formatYen(newRepeatLY.repeat_sales)} 円 ・ 構成比 {newRepeat.repeat_ratio.toFixed(1)}%
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </section>

        {/* 01 — AI 分析サマリー（リポート形式） */}
        <section>
          <SectionHeader eyebrow="01" title="今月のサマリー（AI 分析リポート）" hint="状況の自動分析と、優先度順のネクストアクション。" />
          {(() => {
            const r = buildDashboardReport(STORE_ID, targetYM, overall, contribution, channels);
            return (
              <AiCommentBox tone={r.tone} title="AI 月次分析リポート" headline={r.headline}>
                <AiReportSections sections={r.sections} />
              </AiCommentBox>
            );
          })()}
        </section>

        {/* 02 — 売上変化の物語（素人が読める3要素分解） */}
        <section>
          <SectionHeader
            eyebrow="02"
            title="売上はなぜ変化したか？"
            hint="売上の昨対変化を「アクセス」「CVR」「客単価」の3要素に分けて、何が押し上げ、何が押し下げたかを表示。"
          />
          <div className="grid lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 space-y-4">
              <SalesDecompositionStory
                lastYearSales={overall.lastYear.sales}
                thisYearSales={overall.thisYear.sales}
                accessEffect={overall.contribution.accessEffect}
                cvrEffect={overall.contribution.cvrEffect}
                priceEffect={overall.contribution.priceEffect}
                thisAccess={overall.thisYear.access}
                lastAccess={overall.lastYear.access}
                thisCvr={overall.thisYear.cvr}
                lastCvr={overall.lastYear.cvr}
                thisAvgPrice={overall.thisYear.avg_price}
                lastAvgPrice={overall.lastYear.avg_price}
                accessYoy={overall.yoy.access}
                cvrYoy={overall.yoy.cvr}
                priceYoy={overall.yoy.avg_price}
              />
              {/* 補助グラフ：従来の Waterfall（折りたたみ） */}
              <details className="bg-paper border border-[var(--rule)] rounded-lg group">
                <summary className="cursor-pointer px-5 py-3 text-[12px] font-bold text-ink-muted hover:text-ink select-none flex items-center justify-between">
                  <span>補助グラフ：Waterfall（金額の積み上げ可視化）</span>
                  <span className="text-[10px] text-ink-faint group-open:hidden">▼ 開く</span>
                  <span className="text-[10px] text-ink-faint hidden group-open:inline">▲ 閉じる</span>
                </summary>
                <div className="px-5 pb-5">
                  <WaterfallChart
                    lastYearSales={overall.lastYear.sales}
                    accessEffect={overall.contribution.accessEffect}
                    cvrEffect={overall.contribution.cvrEffect}
                    priceEffect={overall.contribution.priceEffect}
                    thisYearSales={overall.thisYear.sales}
                  />
                </div>
              </details>
            </div>
            <DeclineConcentration
              contribution={contribution}
              totalDelta={overall.thisYear.sales - overall.lastYear.sales}
            />
          </div>
        </section>

        {/* 03 — 日次トレンドチャート（メトリック切替対応） */}
        <section>
          <SectionHeader
            eyebrow="03"
            title={`${metricDef.label}の日次トレンドチャート`}
            hint="今期と昨年同期の日次推移を重ね描画。▼線=最大悪化日 / ▲線=最大好調日（未集計の未来日は除外）。メトリック切替可。"
            right={
              <div className="flex gap-1">
                {METRICS.map((mDef) => (
                  <Link
                    key={mDef.key}
                    href={`/?ym=${targetYM}&metric=${mDef.key}&cmp=${cmpMode}`}
                    scroll={false}
                    className={cn(
                      "px-3 py-1.5 text-[12px] font-medium border rounded-md",
                      mDef.key === metricKey
                        ? "bg-[var(--navy)] text-white border-[var(--navy)]"
                        : "bg-paper border-[var(--rule)] hover:bg-[var(--surface)]",
                    )}
                  >
                    {mDef.label}
                  </Link>
                ))}
              </div>
            }
          />
          <div className="bg-paper border border-[var(--rule)] rounded-lg p-5">
            <TrendChart
              points={currentTrend.points}
              signals={currentTrend.inventorySignals}
              events={eventOverlays}
              yLabel={metricDef.label}
              format={metricDef.format}
              height={300}
              latestDataDate={latestDataDate}
            />
          </div>
          {/* AI日次トレンドリポート（選択メトリック対応） */}
          {(() => {
            const com = buildTrendCommentary(currentTrend.points, metricDef.label, metricDef.formatFn, eventOverlays, latestDataDate);
            if (!com.report.sections.length) return null;
            return (
              <div className="mt-4">
                <AiCommentBox tone={com.report.tone} title={`AI ${metricDef.label}トレンド分析リポート`} headline={com.report.headline}>
                  <AiReportSections sections={com.report.sections} />
                </AiCommentBox>
              </div>
            );
          })()}
        </section>

        {/* 04 — 日次の昨対比較表（先頭10日表示 + 折りたたみ） */}
        <section>
          <SectionHeader
            eyebrow="04"
            title="日次の昨対比較表"
            hint="売上 / アクセス / CVR / 客単価 を「今期 / 昨年 / 昨対」3列で。昨対セルは方向と大きさで色分け。"
          />
          <CollapsibleTable
            totalRows={dailyComparison.length}
            defaultVisible={10}
            visibleSection={
              <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
                <DailyComparisonTable rows={dailyComparison} latestDataDate={latestDataDate} maxRows={10} />
              </div>
            }
            fullSection={
              <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
                <DailyComparisonTable rows={dailyComparison} latestDataDate={latestDataDate} />
              </div>
            }
          />
        </section>

        {/* 05 — チャネル別売上構成（旧 /trend 02 統合） */}
        <section>
          <SectionHeader
            eyebrow="05"
            title="チャネル別 売上構成（昨対）"
            hint="どのチャネルが強いか/弱いかをグラフで一目把握。下の表で詳細指標（アクセス/CVR/客単価）を確認し、各行から該当の分析画面へ遷移。"
          />
          <div className="space-y-4">
            <ChannelSalesChart rows={channels} />
            <ChannelSummaryTable rows={channels} />
          </div>
        </section>

        {/* 06 — 新規 vs リピート 売上構成（旧 /trend 03 統合） */}
        {(newRepeat.new_sales + newRepeat.repeat_sales) > 0 && (() => {
          const lyTotal = newRepeatLY.new_sales + newRepeatLY.repeat_sales;
          const hasLY = lyTotal > 0;
          const newYoy = hasLY && newRepeatLY.new_sales > 0 ? (newRepeat.new_sales - newRepeatLY.new_sales) / newRepeatLY.new_sales : null;
          const repeatYoy = hasLY && newRepeatLY.repeat_sales > 0 ? (newRepeat.repeat_sales - newRepeatLY.repeat_sales) / newRepeatLY.repeat_sales : null;
          const ratioDelta = hasLY ? newRepeat.new_ratio - newRepeatLY.new_ratio : null;
          const yoyText = (v: number | null) => v == null ? "—" : `${v >= 0 ? "▲" : "▼"}${Math.abs(v * 100).toFixed(1)}%`;
          const yoyCls = (v: number | null) => v == null ? "text-ink-faint" : Math.abs(v) < 0.03 ? "text-ink-muted" : v >= 0 ? "text-[var(--green-deep)]" : "text-[var(--red-deep)]";
          const newRanking = [...productRanking].sort((a, b) => b.new_orders - a.new_orders).slice(0, 10);
          const repeatRanking = [...productRanking].sort((a, b) => b.repeat_orders - a.repeat_orders).slice(0, 10);
          return (
            <section>
              <SectionHeader
                eyebrow="06"
                title="新規 vs リピート 売上構成"
                hint="新規顧客と既存顧客の売上比率（当月合計）。新規比率が高すぎると CRM 余地、低すぎると新規獲得余地。"
              />
              <div className="space-y-4">
                {hasLY && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="bg-paper border border-[var(--rule)] rounded-lg p-5">
                      <div className="flex items-baseline justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <span className="inline-block w-2 h-4 bg-[var(--orange)] rounded-sm" />
                          <span className="text-[13px] font-bold text-ink">新規顧客 売上</span>
                        </div>
                        <span className={cn("num text-[13px] font-bold", yoyCls(newYoy))}>{yoyText(newYoy)}</span>
                      </div>
                      <div className="num text-[26px] font-bold text-ink leading-none">{formatJPY(newRepeat.new_sales)}</div>
                      <div className="text-[12px] text-ink-muted mt-2">昨年 {formatJPY(newRepeatLY.new_sales)}</div>
                    </div>
                    <div className="bg-paper border border-[var(--rule)] rounded-lg p-5">
                      <div className="flex items-baseline justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <span className="inline-block w-2 h-4 bg-[var(--navy)] rounded-sm" />
                          <span className="text-[13px] font-bold text-ink">リピート顧客 売上</span>
                        </div>
                        <span className={cn("num text-[13px] font-bold", yoyCls(repeatYoy))}>{yoyText(repeatYoy)}</span>
                      </div>
                      <div className="num text-[26px] font-bold text-ink leading-none">{formatJPY(newRepeat.repeat_sales)}</div>
                      <div className="text-[12px] text-ink-muted mt-2">昨年 {formatJPY(newRepeatLY.repeat_sales)}</div>
                    </div>
                  </div>
                )}
                <div className="bg-paper border border-[var(--rule)] rounded-lg p-5">
                  <div className="mb-1 flex items-baseline justify-between">
                    <span className="text-[11px] eyebrow text-ink-muted">今期（{targetYM}）</span>
                    <span className="num text-[12px] text-ink-muted">合計 {formatJPY(newRepeat.new_sales + newRepeat.repeat_sales)}</span>
                  </div>
                  <div className="h-8 rounded-md overflow-hidden flex shadow-inner mb-3">
                    <div className="bg-[var(--orange)] flex items-center justify-center text-white text-[12px] font-bold" style={{ width: `${newRepeat.new_ratio}%` }}>
                      {newRepeat.new_ratio >= 12 ? `新規 ${newRepeat.new_ratio.toFixed(1)}%` : ""}
                    </div>
                    <div className="bg-[var(--navy)] flex items-center justify-center text-white text-[12px] font-bold" style={{ width: `${newRepeat.repeat_ratio}%` }}>
                      {newRepeat.repeat_ratio >= 12 ? `リピート ${newRepeat.repeat_ratio.toFixed(1)}%` : ""}
                    </div>
                  </div>
                  {hasLY && (
                    <>
                      <div className="mb-1 flex items-baseline justify-between">
                        <span className="text-[11px] eyebrow text-ink-faint">昨年同月（{`${y - 1}-${String(m).padStart(2, "0")}`}）</span>
                        <span className="num text-[12px] text-ink-faint">合計 {formatJPY(lyTotal)}</span>
                      </div>
                      <div className="h-6 rounded-md overflow-hidden flex opacity-65">
                        <div className="bg-[var(--orange)] flex items-center justify-center text-white text-[11px] font-bold" style={{ width: `${newRepeatLY.new_ratio}%` }}>
                          {newRepeatLY.new_ratio >= 12 ? `新規 ${newRepeatLY.new_ratio.toFixed(1)}%` : ""}
                        </div>
                        <div className="bg-[var(--navy)] flex items-center justify-center text-white text-[11px] font-bold" style={{ width: `${newRepeatLY.repeat_ratio}%` }}>
                          {newRepeatLY.repeat_ratio >= 12 ? `リピート ${newRepeatLY.repeat_ratio.toFixed(1)}%` : ""}
                        </div>
                      </div>
                      {ratioDelta != null && Math.abs(ratioDelta) >= 1 && (
                        <div className="mt-3 text-[12px] text-ink-soft">
                          新規比率は昨年から <strong className={cn("font-bold", ratioDelta >= 0 ? "text-[var(--orange-dark)]" : "text-[var(--navy)]")}>
                            {ratioDelta >= 0 ? "+" : ""}{ratioDelta.toFixed(1)}pt
                          </strong>{" "}
                          {ratioDelta >= 0 ? "上昇（新規流入の伸び）" : "低下（リピート比率の上昇）"}。
                        </div>
                      )}
                    </>
                  )}
                </div>
                {productRanking.length > 0 && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    <RankingTable title="新規顧客の購入件数 TOP10" hint="新規獲得に強い商品" headerColor="orange" targetYM={targetYM} rows={newRanking} primaryKey="new" />
                    <RankingTable title="リピート顧客の購入件数 TOP10" hint="既存に愛されてる商品" headerColor="navy" targetYM={targetYM} rows={repeatRanking} primaryKey="repeat" />
                  </div>
                )}
              </div>
            </section>
          );
        })()}

        {/* 07 — 売上急減アラート（旧 /trend 04 統合） */}
        {currentTrend.inventorySignals.length > 0 && (
          <section>
            <SectionHeader
              eyebrow="07"
              title="売上急減アラート"
              hint="売上とアクセスが同時に急減した日。在庫切れ・販売停止の「確認候補」。"
            />
            <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
              <ul>
                {currentTrend.inventorySignals.map((s) => (
                  <li key={s.date} className="flex items-baseline gap-6 px-5 py-3 border-b border-[var(--rule)] last:border-b-0 text-[13px]">
                    <span className="num text-[var(--orange)] font-bold w-[90px]">{s.date.slice(5)}</span>
                    <span className="text-ink-soft">{s.reason}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {/* 08 — マラソン・イベント対比 */}
        <section>
          <SectionHeader
            eyebrow="08"
            title="マラソン・イベント対比"
            hint="対象月のイベント期間（前半/後半マラソン等）と昨年同イベントを左右並列で比較。"
          />
          <EventCompareWidget pairs={eventPairs} />
        </section>
      </div>
    </>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="num text-[16px] font-bold text-ink">{children}</dd>
    </div>
  );
}

function RankingTable({
  title, hint, headerColor, targetYM, rows, primaryKey,
}: {
  title: string;
  hint: string;
  headerColor: "orange" | "navy";
  targetYM: string;
  rows: Array<{
    product_code: string; name: string; sales: number;
    new_orders: number; repeat_orders: number;
    new_ratio: number;
    yoyNew: number | null; yoyRepeat: number | null;
  }>;
  primaryKey: "new" | "repeat";
}) {
  const headerBg = headerColor === "orange" ? "bg-[var(--orange-soft)]" : "bg-[var(--blue-soft)]";
  const headerTxt = headerColor === "orange" ? "text-[var(--orange-dark)]" : "text-[var(--navy)]";
  return (
    <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
      <div className={cn("px-4 py-3 border-b border-[var(--rule)]", headerBg)}>
        <div className={cn("text-[13px] font-bold", headerTxt)}>{title}</div>
        <div className="text-[11px] text-ink-muted mt-0.5">{hint}</div>
      </div>
      <table className="w-full text-[12px]">
        <thead>
          <tr className="bg-[var(--surface)]/60 text-ink-muted">
            <th className="py-2.5 pl-4 pr-2 text-left eyebrow font-bold w-[28px]">#</th>
            <th className="py-2.5 px-2 text-left eyebrow font-bold">商品</th>
            <th className="py-2.5 px-2 text-right eyebrow font-bold w-[58px]">新規</th>
            <th className="py-2.5 px-2 text-right eyebrow font-bold w-[58px]">リピート</th>
            <th className="py-2.5 px-2 text-right eyebrow font-bold w-[62px]">新規率</th>
            <th className="py-2.5 pl-2 pr-4 text-right eyebrow font-bold w-[64px]">昨対</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const yoy = primaryKey === "new" ? r.yoyNew : r.yoyRepeat;
            const yoyText = yoy == null ? "—" : `${yoy >= 0 ? "▲" : "▼"}${Math.abs(yoy * 100).toFixed(0)}%`;
            const yoyCls = yoy == null ? "text-ink-faint" : Math.abs(yoy) < 0.05 ? "text-ink-muted" : yoy >= 0 ? "text-[var(--green-deep)]" : "text-[var(--red-deep)]";
            return (
              <tr key={r.product_code} className="border-t border-[var(--rule)] hover:bg-[var(--paper-warm)]/50">
                <td className="py-2.5 pl-4 pr-2 text-ink-muted num font-bold">{i + 1}</td>
                <td className="py-2.5 px-2">
                  <Link href={`/products/${encodeURIComponent(r.product_code)}?ym=${targetYM}`} className="hover:text-[var(--orange)] block min-w-0">
                    <div className="line-clamp-1 text-ink font-medium">{sanitizeProductName(r.name).slice(0, 40)}</div>
                    <div className="num text-[10px] text-ink-faint">{r.product_code}</div>
                  </Link>
                </td>
                <td className={cn("py-2.5 px-2 text-right num", primaryKey === "new" ? "font-bold text-[var(--orange-dark)]" : "text-ink-muted")}>{r.new_orders}</td>
                <td className={cn("py-2.5 px-2 text-right num", primaryKey === "repeat" ? "font-bold text-[var(--navy)]" : "text-ink-muted")}>{r.repeat_orders}</td>
                <td className="py-2.5 px-2 text-right num text-ink-soft">{(r.new_ratio * 100).toFixed(0)}%</td>
                <td className={cn("py-2.5 pl-2 pr-4 text-right num font-bold text-[11px]", yoyCls)}>{yoyText}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function FactorBox({ label, value, yoy }: { label: string; value: number; yoy: number | null }) {
  const isNeg = value < 0;
  const color = isNeg ? "text-red" : "text-green";
  const bg = isNeg ? "bg-[var(--red-soft)]/40" : "bg-[var(--green-soft)]/40";
  return (
    <div className={`rounded-md p-2.5 ${bg} border border-[var(--rule)]`}>
      <div className="text-[11px] text-ink-muted font-medium">{label}変化の影響</div>
      <div className={`num text-[16px] font-bold mt-1 ${color}`}>
        {isNeg ? "▲" : "+"}{formatYen(Math.abs(value))}円
      </div>
      <div className="text-[10px] text-ink-muted mt-0.5">
        {label}昨対 {yoy != null ? `${yoy >= 0 ? "+" : "▲"}${Math.abs(yoy * 100).toFixed(1)}%` : "—"}
      </div>
    </div>
  );
}
