import Link from "next/link";
import { PageHeader, SectionHeader } from "@/components/PageHeader";
import { KpiCard } from "@/components/KpiCard";
import { TrendChart } from "@/components/TrendChart";
import { AiCommentBox } from "@/components/ui/AiCommentBox";
import { AiReportSections } from "@/components/ui/AiReportSections";
import { YoyChip } from "@/components/ui/YoyChip";
import { CollapsibleTableRows } from "@/components/ui/CollapsibleTableRows";
import { getYearMonthsWithYoY } from "@/lib/analysis/store";
import { STORE_DISPLAY_NAME } from "@/lib/storeConfig";
import {
  getAffiliateOverallCompare,
  getAffiliateProductCompares,
  type AffiliateProductCompare,
} from "@/lib/analysis/channels";
import {
  getAffiliateDailySeries,
  getAffiliateDailyTrend,
  getAffiliateLatestDate,
  getAffiliateCommission,
  getProductNameMap,
  buildAffiliateInsight,
} from "@/lib/analysis/affiliate";
import { getEventOverlays } from "@/lib/analysis/eventOverlays";
import { getEventsForMonth } from "@/lib/analysis/events";
import { getLatestDataDate } from "@/lib/data/availability";
import { formatYen, formatYenFull, sanitizeProductName, cn } from "@/lib/utils";

type SearchParams = Promise<{ ym?: string; cmp?: string }>;
const STORE_ID = 1;

function renderBold(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((p, i) =>
    p.startsWith("**") && p.endsWith("**") ? (
      <strong key={i} className="text-ink font-bold">{p.slice(2, -2)}</strong>
    ) : (
      <span key={i}>{p}</span>
    ),
  );
}

function ProductRow({
  r,
  targetYM,
  name,
  commission,
}: {
  r: AffiliateProductCompare;
  targetYM: string;
  name: string;
  commission: number;
}) {
  const isSpike = r.maxDailySales > 0 && r.maxDailySales > r.thisYearSales * 0.5;
  // 商品名は products テーブル優先、無ければ集計側の名前、最後に管理番号
  const displayName = sanitizeProductName(name) || sanitizeProductName(r.name) || r.product_code;
  return (
    <tr className="border-t border-[var(--rule)] hover:bg-[var(--surface)]/30">
      <td className="py-2.5 pl-4 pr-3">
        <Link
          href={`/products/${encodeURIComponent(r.product_code)}?ym=${targetYM}`}
          className="block hover:text-[var(--orange)]"
        >
          <div className="line-clamp-1 max-w-[360px] text-[12px] text-ink font-medium">{displayName}</div>
          <div className="num text-[10px] text-ink-muted">管理番号 {r.product_code}</div>
        </Link>
      </td>
      <td className="py-2.5 px-3 text-right num text-ink font-medium">{formatYenFull(r.thisYearSales)}</td>
      <td className="py-2.5 px-3 text-right num text-ink-muted">{formatYenFull(r.lastYearSales)}</td>
      <td className="py-2.5 px-3 text-right"><YoyChip value={r.yoySales} /></td>
      <td className="py-2.5 px-3 text-right num">{r.thisYearOrders.toLocaleString("ja-JP")}</td>
      <td className="py-2.5 px-3 text-right num text-ink-muted">{commission > 0 ? formatYenFull(commission) : "—"}</td>
      <td className="py-2.5 pl-3 pr-4">
        {r.spikeDate && (
          <span className="num text-[11px] text-ink-soft">
            {r.spikeDate.slice(5)}
            {isSpike && (
              <span className="ml-2 inline-block px-1.5 py-0.5 text-[9px] font-semibold text-[var(--amber-deep)] bg-[var(--amber-soft)] rounded">
                バズ可能性
              </span>
            )}
          </span>
        )}
      </td>
    </tr>
  );
}

export default async function AffiliatePage({ searchParams }: { searchParams: SearchParams }) {
  const { ym: ymParam, cmp: cmpParam } = await searchParams;
  // monthly_product または affiliate に当年/前年が揃う月を採用
  const available = getYearMonthsWithYoY(STORE_ID);
  const targetYM = ymParam || available[0];
  if (!targetYM) return <div className="p-10">対象月がありません</div>;

  const [y, m] = targetYM.split("-").map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  const start = `${y}-${String(m).padStart(2, "0")}-01`;
  const monthEnd = `${y}-${String(m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  // 比較モード: span=昨年同時期(当月は最新データ日まで) / full=昨年同月。既定span。
  const latestDataDate = getLatestDataDate(STORE_ID);
  const cmpMode: "span" | "full" = cmpParam === "full" ? "full" : "span";
  const incomplete = !!(latestDataDate && latestDataDate >= start && latestDataDate < monthEnd);
  const end = cmpMode === "span" && incomplete ? latestDataDate! : monthEnd;
  const dayCap = cmpMode === "span" && incomplete ? end : undefined;

  const overall = getAffiliateOverallCompare(STORE_ID, targetYM, dayCap);
  const products = getAffiliateProductCompares(STORE_ID, targetYM);
  const dailySeries = getAffiliateDailySeries(STORE_ID, targetYM);
  const dailyTrend = getAffiliateDailyTrend(STORE_ID, targetYM);
  const latestDate = getAffiliateLatestDate(STORE_ID, targetYM);
  const eventOverlays = getEventOverlays(start, end);
  const monthEvents = getEventsForMonth(targetYM);
  const nameMap = getProductNameMap(STORE_ID);
  const { total: commissionTotal, byCode: commissionByCode } = getAffiliateCommission(STORE_ID, targetYM);
  const insight = buildAffiliateInsight(STORE_ID, targetYM, products, commissionTotal);

  // ROAS（アフィリ売上 ÷ 支払手数料）の昨対。手数料を広告費とみなした投資効率。
  const lastYM = `${y - 1}-${String(m).padStart(2, "0")}`;
  const lastCommission = getAffiliateCommission(STORE_ID, lastYM).total;
  const thisRoas = commissionTotal > 0 ? (overall.thisYear.sales / commissionTotal) * 100 : null;
  const lastRoas = lastCommission > 0 ? (overall.lastYear.sales / lastCommission) * 100 : null;
  const roasYoy = thisRoas != null && lastRoas != null && lastRoas !== 0 ? (thisRoas - lastRoas) / lastRoas : null;

  // KpiCard 用スパークライン（当月日次）
  const salesSpark = dailySeries.map((d) => ({ x: String(d.day), thisYear: d.sales }));
  const ordersSpark = dailySeries.map((d) => ({ x: String(d.day), thisYear: d.orders }));
  const commissionSpark = dailySeries.map((d) => ({ x: String(d.day), thisYear: d.commission }));

  // 上位売上10商品＋折りたたみ
  const top10 = products.slice(0, 10);
  const rest = products.slice(10);

  return (
    <>
      <PageHeader
        eyebrow={`Affiliate · ${STORE_DISPLAY_NAME}`}
        title={`アフィリエイト分析 ${targetYM.replace("-", "年")}月`}
        subtitle="商品×日次トレンドと昨対。急上昇（バズ）検知。"
        comparisonLabel={
          cmpMode === "span" && incomplete
            ? `比較：前年同時期（${start.slice(5).replace("-", "/")}〜${end.slice(5).replace("-", "/")} を昨年同日付と対比）`
            : "比較：前年同月"
        }
        right={
          <div className="flex items-center gap-2.5">
            <div className="flex gap-1.5">
              {([["span", "同時期"], ["full", "月間"]] as const).map(([k, label]) => (
                <Link
                  key={k}
                  href={`/affiliate?ym=${targetYM}&cmp=${k}`}
                  className={cn(
                    "px-2.5 py-1 text-[11px] border rounded-sm transition-colors",
                    cmpMode === k
                      ? "bg-[var(--navy)] text-white border-[var(--navy)]"
                      : "border-[var(--rule)] hover:bg-[var(--surface)]",
                  )}
                >
                  {label}
                </Link>
              ))}
            </div>
            <div className="flex gap-1.5">
              {available.map((ym) => (
                <Link
                  key={ym}
                  href={`/affiliate?ym=${ym}&cmp=${cmpMode}`}
                  className={cn(
                    "px-2.5 py-1 text-[11px] num border rounded-sm transition-colors",
                    ym === targetYM
                      ? "bg-ink text-paper border-ink"
                      : "border-[var(--rule)] hover:bg-[var(--surface)]",
                  )}
                >
                  {ym}
                </Link>
              ))}
            </div>
          </div>
        }
      />
      <div className="px-8 py-8 space-y-10">
        {/* 01 — 月次集計と昨対（必ず最上部） */}
        <section>
          <SectionHeader eyebrow="01" title="月次集計と昨対" hint="主要指標。ROASは「アフィリ売上 ÷ 支払手数料」で算出し昨対表示。" />
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
            <KpiCard
              label="アフィリ売上"
              labelEn="Sales"
              value={formatYen(overall.thisYear.sales)}
              unit="円"
              yoy={overall.yoy.sales}
              prevValue={formatYenFull(overall.lastYear.sales)}
              spark={salesSpark}
              sparkColor={overall.yoy.sales != null && overall.yoy.sales >= 0 ? "blue" : "red"}
              icon="sales"
            />
            <KpiCard
              label="注文件数"
              labelEn="Orders"
              value={overall.thisYear.orders.toLocaleString("ja-JP")}
              unit="件"
              yoy={overall.yoy.orders}
              prevValue={`${overall.lastYear.orders.toLocaleString("ja-JP")} 件`}
              spark={ordersSpark}
              sparkColor={overall.yoy.orders != null && overall.yoy.orders >= 0 ? "green" : "red"}
              icon="access"
            />
            <KpiCard
              label="支払手数料"
              labelEn="Commission"
              value={formatYen(commissionTotal)}
              unit="円"
              prevValue={`昨年 ${formatYen(lastCommission)}円`}
              spark={commissionSpark}
              sparkColor="amber"
              icon="avg_price"
            />
            <KpiCard
              label="ROAS（投資効率）"
              labelEn="Return"
              value={thisRoas != null ? thisRoas.toFixed(0) : "—"}
              unit="%"
              yoy={roasYoy}
              prevValue={lastRoas != null ? `昨年 ${lastRoas.toFixed(0)}%` : "昨年 —"}
              icon="cvr"
            />
            <KpiCard
              label="対象商品数"
              labelEn="SKUs"
              value={overall.thisYear.uniqueProducts.toLocaleString("ja-JP")}
              unit="商品"
              prevValue={`${overall.lastYear.uniqueProducts} 商品`}
            />
          </div>
        </section>

        {/* 02 — AI アフィリエイト分析リポート（01 の次） */}
        {insight && (
          <section>
            <SectionHeader eyebrow="02" title="AI アフィリエイト分析リポート" hint="売上・手数料・バズ・主力依存度を自動診断。" />
            <AiCommentBox tone={insight.report.tone} title="AI アフィリエイト分析リポート" headline={insight.report.headline}>
              <AiReportSections sections={insight.report.sections} />
            </AiCommentBox>
          </section>
        )}

        <section>
          <SectionHeader
            eyebrow="03"
            title="日次トレンドチャート"
            hint="今期と昨年同期の日次アフィリ売上を重ね描画。色帯はマラソン・スーパーSALE期間。"
          />
          <div className="bg-paper border border-[var(--rule)] rounded-lg p-5">
            <TrendChart
              points={dailyTrend}
              events={eventOverlays}
              yLabel="アフィリ売上"
              format="yen"
              height={300}
              latestDataDate={latestDate}
            />
            {/* 当月イベントの記載（いつ・何が）＋リンク */}
            <div className="mt-4 border-t border-[var(--rule)] pt-4">
              <div className="eyebrow text-ink-muted mb-2">当月の楽天イベント（いつ・何があったか）</div>
              {monthEvents.length === 0 ? (
                <p className="text-[12px] text-ink-muted">対象月に登録された楽天イベントはありません。</p>
              ) : (
                <ul className="flex flex-wrap gap-2">
                  {monthEvents.map((e) => {
                    const sd = e.start_at.slice(0, 10);
                    const ed = e.end_at.slice(0, 10);
                    const range = sd === ed ? sd.slice(5) : `${sd.slice(5)}〜${ed.slice(5)}`;
                    return (
                      <li key={e.id}>
                        <Link
                          href={`/events?a=${e.id}`}
                          className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-md border border-[var(--rule)] bg-paper hover:bg-[var(--surface)] transition-colors text-[12px]"
                        >
                          <span className="num text-ink-muted shrink-0">{range}</span>
                          <span className="text-ink font-medium">{e.event_name}</span>
                          <span className="text-[var(--orange)] shrink-0">詳細 →</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </section>

        <section>
          <SectionHeader
            eyebrow="04"
            title="商品別 アフィリエイト売上（昨対）"
            hint="売上上位10商品を表示（残りは折りたたみ）。月内最大日次売上が月合計の50%以上の商品は「バズ可能性」と注釈。商品名クリックで個別詳細へ。"
          />
          <div className="rule-top">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="bg-[var(--surface)]/50 text-ink-muted">
                  <th className="py-3 pl-4 pr-3 text-left eyebrow font-semibold">商品</th>
                  <th className="py-3 px-3 text-right eyebrow font-semibold">今期 売上</th>
                  <th className="py-3 px-3 text-right eyebrow font-semibold">昨年 売上</th>
                  <th className="py-3 px-3 text-right eyebrow font-semibold">昨対</th>
                  <th className="py-3 px-3 text-right eyebrow font-semibold">注文</th>
                  <th className="py-3 px-3 text-right eyebrow font-semibold">手数料</th>
                  <th className="py-3 pl-3 pr-4 text-left eyebrow font-semibold">急上昇日</th>
                </tr>
              </thead>
              <tbody>
                {top10.map((r) => (
                  <ProductRow
                    key={r.product_code}
                    r={r}
                    targetYM={targetYM}
                    name={nameMap.get(r.product_code) ?? ""}
                    commission={commissionByCode.get(r.product_code) ?? 0}
                  />
                ))}
                {rest.length > 0 && (
                  <CollapsibleTableRows count={rest.length} colSpan={7}>
                    {rest.map((r) => (
                      <ProductRow
                        key={r.product_code}
                        r={r}
                        targetYM={targetYM}
                        name={nameMap.get(r.product_code) ?? ""}
                        commission={commissionByCode.get(r.product_code) ?? 0}
                      />
                    ))}
                  </CollapsibleTableRows>
                )}
                {products.length === 0 && (
                  <tr>
                    <td colSpan={7} className="text-center text-ink-muted py-10">
                      対象月のアフィリエイト売上はありません
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
