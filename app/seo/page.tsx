import Link from "next/link";
import { PageHeader, SectionHeader } from "@/components/PageHeader";
import { KpiCard } from "@/components/KpiCard";
import { AiCommentBox } from "@/components/ui/AiCommentBox";
import { AiReportSections } from "@/components/ui/AiReportSections";
import { buildSeoReport } from "@/lib/analysis/seoCommentary";
import { getAccessSourcesForMonth, getAccessKeywordsForMonth } from "@/lib/analysis/accessSource";
import { CollapsibleTable } from "@/components/ui/CollapsibleTable";
import { ChannelMemoBox } from "@/components/ui/ChannelMemoBox";
import { Sparkline, MiniCompareBars } from "@/components/charts/Sparkline";
import { getYearMonthsWithYoY } from "@/lib/analysis/store";
import { getLatestDataDate } from "@/lib/data/availability";
import { getChannelComparisons } from "@/lib/analysis/trend";
import { STORE_DISPLAY_NAME } from "@/lib/storeConfig";
import {
  getSeoMonthlySeries,
  getSeoProductTop,
  getSeoCheckCandidates,
  getProductMonthlyAccessSeries,
} from "@/lib/analysis/seo";
import type { SeoProductRow } from "@/lib/analysis/seo";
import { cn, formatYen, formatYenFull, sanitizeProductName } from "@/lib/utils";

type SearchParams = Promise<{ ym?: string; sort?: string; checkSort?: string; cmp?: string }>;
const STORE_ID = 1;

const PRODUCT_SORT_OPTS = [
  { key: "seo_desc", label: "SEO売上の高い順", cmp: (a: SeoProductRow, b: SeoProductRow) => b.seo_sales - a.seo_sales },
  { key: "yoy_worst", label: "昨対が悪い順", cmp: (a: SeoProductRow, b: SeoProductRow) => (a.yoy_seo_sales ?? 0) - (b.yoy_seo_sales ?? 0) },
  { key: "ratio_desc", label: "SEO比率の高い順", cmp: (a: SeoProductRow, b: SeoProductRow) => {
      const ra = a.overall_sales > 0 ? a.seo_sales / a.overall_sales : 0;
      const rb = b.overall_sales > 0 ? b.seo_sales / b.overall_sales : 0;
      return rb - ra;
    } },
] as const;

const CHECK_SORT_OPTS = [
  { key: "diff_asc", label: "件数の減少が大きい順（推奨）", cmp: (a: { this_overall_access: number; last_overall_access: number }, b: { this_overall_access: number; last_overall_access: number }) =>
      (a.this_overall_access - a.last_overall_access) - (b.this_overall_access - b.last_overall_access) },
  { key: "pct_asc", label: "割合の悪化が大きい順", cmp: (a: { yoy_access: number }, b: { yoy_access: number }) => a.yoy_access - b.yoy_access },
  { key: "vol_desc", label: "今期アクセス数が多い順", cmp: (a: { this_overall_access: number }, b: { this_overall_access: number }) => b.this_overall_access - a.this_overall_access },
] as const;

export default async function SeoPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const available = getYearMonthsWithYoY(STORE_ID);
  const targetYM = sp.ym || available[0];
  if (!targetYM) return <div className="p-10">対象月がありません</div>;

  const [y, m] = targetYM.split("-").map(Number);
  const lastYearYM = `${y - 1}-${String(m).padStart(2, "0")}`;

  const series = getSeoMonthlySeries(STORE_ID, 24);
  const products = getSeoProductTop(STORE_ID, targetYM, 200);
  const checkList = getSeoCheckCandidates(STORE_ID, targetYM);

  // 当月 + 昨年同月のデータ
  const curMonth = series.find((s) => s.ym === targetYM);
  const lyMonth = series.find((s) => s.ym === lastYearYM);

  // SEO残差KPI（最上部表示用）
  const lastDay = new Date(y, m, 0).getDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  const periodStart = `${y}-${pad(m)}-01`;
  const monthEnd = `${y}-${pad(m)}-${pad(lastDay)}`;
  // 比較モード: span=昨年同時期(当月は最新データ日まで) / full=昨年同月。既定span。
  const latestDataDate = getLatestDataDate(STORE_ID);
  const cmpMode: "span" | "full" = sp.cmp === "full" ? "full" : "span";
  const incomplete = !!(latestDataDate && latestDataDate >= periodStart && latestDataDate < monthEnd);
  const periodEnd = cmpMode === "span" && incomplete ? latestDataDate! : monthEnd;
  const channels = getChannelComparisons(STORE_ID, periodStart, periodEnd);
  const seoCh = channels.find((c) => c.channel.key === "other"); // 残差（SEO・CRM 含む）

  // ソート
  const sortKey = sp.sort || PRODUCT_SORT_OPTS[0].key;
  const sortOpt = PRODUCT_SORT_OPTS.find((o) => o.key === sortKey) ?? PRODUCT_SORT_OPTS[0];
  const sortedProducts = [...products].sort(sortOpt.cmp);

  const checkSortKey = sp.checkSort || CHECK_SORT_OPTS[0].key;
  const checkSortOpt = CHECK_SORT_OPTS.find((o) => o.key === checkSortKey) ?? CHECK_SORT_OPTS[0];
  const sortedCheckList = [...checkList].sort(checkSortOpt.cmp);

  return (
    <>
      <PageHeader
        eyebrow={`SEO · ${STORE_DISPLAY_NAME}`}
        title={`SEO・その他チャネル ${targetYM.replace("-", "年")}月`}
        periodLabel={targetYM}
        comparisonLabel={
          cmpMode === "span" && incomplete
            ? `比較：前年同時期（${periodStart.slice(5).replace("-", "/")}〜${periodEnd.slice(5).replace("-", "/")} を昨年同日付と対比）`
            : "比較：前年同月"
        }
        right={
          <div className="flex items-center gap-3">
            <div className="flex gap-1.5">
              {([["span", "同時期"], ["full", "月間"]] as const).map(([k, label]) => (
                <Link
                  key={k}
                  href={`/seo?ym=${targetYM}&cmp=${k}`}
                  className={cn(
                    "px-3 py-1.5 text-[12px] font-medium border rounded-md transition-colors",
                    cmpMode === k
                      ? "bg-[var(--ink)] text-white border-[var(--ink)]"
                      : "bg-paper border-[var(--rule)] hover:bg-[var(--surface)]",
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
                  href={`/seo?ym=${ym}&cmp=${cmpMode}`}
                  className={cn(
                    "px-3 py-1.5 text-[12px] num font-medium border rounded-md transition-colors",
                    ym === targetYM
                      ? "bg-[var(--navy)] text-white border-[var(--navy)]"
                      : "bg-paper border-[var(--rule)] hover:bg-[var(--surface)]",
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
        {/* 00 — SEO・その他 KPI（残差ロジック、ダッシュボードと統一） */}
        <section>
          <SectionHeader
            eyebrow="00"
            title="SEO・その他チャネル KPI（残差ロジック）"
            hint="楽天TOP・カテゴリ・特集・直接流入・CRMメルマガ等を含む「全体 − 広告 − アフィリ」の残差。前年同月との比較。"
          />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard
              label="売上"
              labelEn="Sales"
              value={formatYen(seoCh?.channel.sales ?? 0)}
              unit="円"
              yoy={seoCh?.yoy.sales ?? null}
              prevValue={`昨年 ${formatYenFull(seoCh?.lastYear.sales ?? 0)}`}
              icon="sales"
            />
            <KpiCard
              label="アクセス"
              labelEn="Access"
              value={(seoCh?.channel.access ?? 0).toLocaleString("ja-JP")}
              unit="人"
              yoy={seoCh?.yoy.access ?? null}
              prevValue={`昨年 ${(seoCh?.lastYear.access ?? 0).toLocaleString("ja-JP")} 人`}
              icon="access"
            />
            <KpiCard
              label="CVR (転換率)"
              labelEn="Conversion"
              value={seoCh?.channel.cvr != null ? (seoCh.channel.cvr * 100).toFixed(2) : "—"}
              unit="%"
              yoy={seoCh?.yoy.cvr ?? null}
              prevValue={seoCh?.lastYear.cvr != null ? `昨年 ${(seoCh.lastYear.cvr * 100).toFixed(2)} %` : "—"}
              icon="cvr"
            />
            <KpiCard
              label="客単価"
              labelEn="Avg. Spend"
              value={seoCh?.channel.avg_price != null ? formatYen(seoCh.channel.avg_price) : "—"}
              unit="円"
              yoy={seoCh?.yoy.avg_price ?? null}
              prevValue={seoCh?.lastYear.avg_price != null ? `昨年 ${formatYenFull(seoCh.lastYear.avg_price)}` : "—"}
              icon="avg_price"
            />
          </div>
        </section>

        {/* 01 — AI 分析リポート */}
        <section>
          {(() => {
            const r = buildSeoReport(targetYM, lastYearYM, curMonth, lyMonth, products, sortedCheckList);
            return (
              <AiCommentBox tone={r.tone} title="AI SEO・その他チャネル分析リポート" headline={r.headline}>
                <AiReportSections sections={r.sections} />
              </AiCommentBox>
            );
          })()}
        </section>

        {/* 02 — 商品別 SEO 経由売上 TOP */}
        <section>
          <SectionHeader
            eyebrow="02"
            title="商品別 SEO・その他経由売上 TOP"
            hint={`合計 ${formatYen(products.reduce((s, p) => s + p.seo_sales, 0))}円 を商品別に按分（残差ロジック）`}
            right={
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-ink-muted">並び替え:</span>
                <div className="flex gap-1">
                  {PRODUCT_SORT_OPTS.map((o) => (
                    <Link
                      key={o.key}
                      href={`/seo?ym=${targetYM}&cmp=${cmpMode}&sort=${o.key}${sp.checkSort ? `&checkSort=${sp.checkSort}` : ""}`}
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
            const tableHeader = (
              <thead>
                <tr className="bg-[var(--surface)]/80 text-ink-muted">
                  <th className="py-3 pl-5 pr-3 text-left eyebrow font-bold">商品</th>
                  <th className="py-3 px-3 text-right eyebrow font-bold">全体売上</th>
                  <th className="py-3 px-3 text-right eyebrow font-bold">広告</th>
                  <th className="py-3 px-3 text-right eyebrow font-bold">アフィリ</th>
                  <th className="py-3 px-3 text-right eyebrow font-bold">SEO・その他</th>
                  <th className="py-3 pl-3 pr-5 text-right eyebrow font-bold">昨対 SEO</th>
                </tr>
              </thead>
            );
            const renderRow = (p: SeoProductRow) => (
              <tr key={p.product_id} className="border-t border-[var(--rule)] hover:bg-[var(--paper-warm)]">
                <td className="py-3 pl-5 pr-3">
                  <Link href={`/products/${encodeURIComponent(p.product_code)}?ym=${targetYM}`} className="block hover:text-[var(--orange)]">
                    <div className="line-clamp-1 max-w-[400px] text-ink font-medium">{sanitizeProductName(p.name) || p.product_code}</div>
                    <div className="num text-[11px] text-ink-muted">{p.product_code}</div>
                  </Link>
                </td>
                <td className="py-3 px-3 text-right num text-ink">{formatYen(p.overall_sales)}円</td>
                <td className="py-3 px-3 text-right num text-blue">{formatYen(p.ad_sales)}円</td>
                <td className="py-3 px-3 text-right num text-[var(--purple)]">{formatYen(p.affiliate_sales)}円</td>
                <td className="py-3 px-3 text-right num text-[var(--green-deep)] font-bold">{formatYen(p.seo_sales)}円</td>
                <td className="py-3 pl-3 pr-5 text-right">
                  {p.yoy_seo_sales == null ? (
                    <span className="text-ink-faint text-[11px]">—</span>
                  ) : (
                    <span className={cn("num text-[12px] font-bold", p.yoy_seo_sales >= 0 ? "text-[var(--green-deep)]" : "text-[var(--red-deep)]")}>
                      {p.yoy_seo_sales >= 0 ? "▲" : "▼"}{Math.abs(p.yoy_seo_sales * 100).toFixed(1)}%
                    </span>
                  )}
                </td>
              </tr>
            );
            const visibleSection = (
              <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
                <table className="w-full text-[13px]">{tableHeader}<tbody>{sortedProducts.slice(0, 10).map(renderRow)}</tbody></table>
              </div>
            );
            const fullSection = (
              <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
                <table className="w-full text-[13px]">{tableHeader}<tbody>{sortedProducts.map(renderRow)}</tbody></table>
              </div>
            );
            return <CollapsibleTable totalRows={sortedProducts.length} visibleSection={visibleSection} fullSection={fullSection} />;
          })()}
        </section>

        {/* 03 — 楽天検索順位の確認が必要な商品 */}
        <section>
          <SectionHeader
            eyebrow="03"
            title="楽天検索順位の確認が必要な商品"
            hint="全体アクセスが昨対で大きく低下しているのに、広告アクセスは維持されている商品 → SEO/オーガニック起因の可能性"
            right={
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-ink-muted">並び替え:</span>
                <div className="flex gap-1">
                  {CHECK_SORT_OPTS.map((o) => (
                    <Link
                      key={o.key}
                      href={`/seo?ym=${targetYM}&cmp=${cmpMode}${sp.sort ? `&sort=${sp.sort}` : ""}&checkSort=${o.key}`}
                      scroll={false}
                      className={cn(
                        "px-2.5 py-1 text-[11px] font-medium rounded-md border",
                        o.key === checkSortKey ? "bg-[var(--navy)] text-white border-[var(--navy)]" : "bg-paper border-[var(--rule)] text-ink-soft hover:bg-[var(--surface)]",
                      )}
                    >
                      {o.label}
                    </Link>
                  ))}
                </div>
              </div>
            }
          />
          {sortedCheckList.length === 0 ? (
            <div className="bg-paper border border-[var(--rule)] rounded-lg p-5 text-[13px] text-ink-muted">
              該当商品はありません。
            </div>
          ) : (
            <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="bg-[var(--surface)]/80 text-ink-muted">
                    <th className="py-3 pl-5 pr-3 text-left eyebrow font-bold">商品</th>
                    <th className="py-3 px-3 text-right eyebrow font-bold">今期アクセス</th>
                    <th className="py-3 px-3 text-right eyebrow font-bold">昨年</th>
                    <th className="py-3 px-3 text-right eyebrow font-bold">差分</th>
                    <th className="py-3 px-3 text-right eyebrow font-bold">昨対 %</th>
                    <th className="py-3 px-3 text-center eyebrow font-bold">6ヶ月推移</th>
                    <th className="py-3 px-3 text-center eyebrow font-bold">昨年/今期</th>
                    <th className="py-3 pl-3 pr-5 text-right eyebrow font-bold">楽天検索</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedCheckList.map((c) => {
                    const diff = c.this_overall_access - c.last_overall_access;
                    const cleanName = sanitizeProductName(c.name) || c.product_code;
                    const firstKw = cleanName.split(/[\s　]+/)[0] || cleanName.slice(0, 10);
                    const searchUrl = `https://search.rakuten.co.jp/search/mall/${encodeURIComponent(firstKw)}/`;
                    const series = getProductMonthlyAccessSeries(STORE_ID, c.product_code, targetYM, 6);
                    return (
                      <tr key={c.product_code} className="border-t border-[var(--rule)]">
                        <td className="py-3 pl-5 pr-3">
                          <div className="line-clamp-1 max-w-[280px] text-ink font-medium">{cleanName}</div>
                          <div className="num text-[11px] text-ink-muted">{c.product_code}</div>
                        </td>
                        <td className="py-3 px-3 text-right num text-ink">{c.this_overall_access.toLocaleString("ja-JP")}</td>
                        <td className="py-3 px-3 text-right num text-ink-muted">{c.last_overall_access.toLocaleString("ja-JP")}</td>
                        <td className="py-3 px-3 text-right num text-[var(--red-deep)] font-bold">{diff.toLocaleString("ja-JP")}</td>
                        <td className="py-3 px-3 text-right num text-[var(--red-deep)] font-bold">{(c.yoy_access * 100).toFixed(1)}%</td>
                        <td className="py-3 px-3 text-center align-middle">
                          <div className="inline-block">
                            <Sparkline data={series.values} labels={series.labels} width={110} height={28} autoTrend />
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center align-middle">
                          <div className="inline-block">
                            <MiniCompareBars
                              current={c.this_overall_access}
                              previous={c.last_overall_access}
                              currentLabel={`今期 ${targetYM}`}
                              previousLabel={`昨年 ${lastYearYM}`}
                            />
                          </div>
                        </td>
                        <td className="py-3 pl-3 pr-5 text-right">
                          <a
                            href={searchUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[12px] font-bold text-[var(--orange)] hover:underline whitespace-nowrap"
                          >
                            楽天で検索「{firstKw.slice(0, 8)}」 →
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="px-5 py-2.5 border-t border-[var(--rule)] text-[11px] text-ink-muted bg-[var(--surface)]/30">
                ※ 「6ヶ月推移」は商品別月次アクセスの折れ線。線色：緑＝右肩上がり / 赤＝下降トレンド / 紺＝横ばい（始端 vs 終端で判定）。<br />
                ※ 「昨年/今期」のミニ棒は左＝昨年（グレー）、右＝今期（色付き）。<br />
                ※ 楽天検索順位データ自体の自動取得は Phase 13 以降を予定。現状は流入数の差分から候補リストを抽出。
              </div>
            </div>
          )}
        </section>

        {/* 04 — 流入元別アクセス分析（C-1） */}
        <section>
          <SectionHeader
            eyebrow="04"
            title="流入元別アクセス分析"
            hint="楽天TOP / 検索 / カテゴリ / メルマガ / 直接 など、どの経路でユーザーがお店に来ているかの内訳。"
          />
          {(() => {
            const sources = getAccessSourcesForMonth(STORE_ID, targetYM);
            const keywords = getAccessKeywordsForMonth(STORE_ID, targetYM, 20);
            const hasData = sources.length > 0 || keywords.length > 0;
            if (!hasData) {
              return (
                <div className="bg-paper border border-[var(--rule)] rounded-lg p-5">
                  <div className="text-[13px] text-ink-muted">
                    <strong className="text-ink">データ未取得</strong> ：楽天 RMS「店舗カルテ → アクセス分析 → 集客元別 / 検索KW別」の CSV を取り込むとここに分析が表示されます。
                  </div>
                  <div className="mt-3 text-[12px] text-ink-faint">
                    取り込み方法：<code className="bg-[var(--surface)] px-1.5 py-0.5 rounded">npx tsx scripts/import-csv.ts サンプル商店 path/to/csv</code>。ファイル名が <code>access_source*.csv</code> / <code>access_keyword*.csv</code> / <code>*集客元*.csv</code> / <code>*検索KW*.csv</code> パターンに合致するCSVを自動認識。
                  </div>
                </div>
              );
            }
            const totalAccess = sources.reduce((s, x) => s + x.access, 0);
            return (
              <div className="space-y-4">
                {/* 流入元別 構成 */}
                {sources.length > 0 && (
                  <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
                    <div className="px-4 py-3 bg-[var(--surface)]/60 border-b border-[var(--rule)]">
                      <div className="text-[13px] font-bold text-ink">集客元別 構成（{targetYM}）</div>
                      <div className="text-[11px] text-ink-muted mt-0.5">合計 {totalAccess.toLocaleString("ja-JP")} アクセス</div>
                    </div>
                    <table className="w-full text-[13px]">
                      <thead>
                        <tr className="bg-[var(--surface)]/40 text-ink-muted">
                          <th className="py-2.5 pl-5 pr-3 text-left eyebrow font-bold">集客元</th>
                          <th className="py-2.5 px-3 text-right eyebrow font-bold w-[120px]">アクセス</th>
                          <th className="py-2.5 px-3 text-right eyebrow font-bold w-[80px]">構成比</th>
                          <th className="py-2.5 pl-3 pr-5 text-left eyebrow font-bold">バー</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sources.map((s, i) => {
                          const pct = totalAccess > 0 ? (s.access / totalAccess) * 100 : 0;
                          return (
                            <tr key={s.source + i} className="border-t border-[var(--rule)]">
                              <td className="py-3 pl-5 pr-3 text-ink font-medium">{s.source}</td>
                              <td className="py-3 px-3 text-right num text-[14px] font-bold text-ink">{s.access.toLocaleString("ja-JP")}</td>
                              <td className="py-3 px-3 text-right num text-[12px] text-ink-soft">{pct.toFixed(1)}%</td>
                              <td className="py-3 pl-3 pr-5">
                                <div className="h-3 bg-[var(--surface)] rounded-sm overflow-hidden">
                                  <div className="h-full bg-[var(--green)]" style={{ width: `${pct}%` }} />
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* 検索KW別 TOP20 */}
                {keywords.length > 0 && (
                  <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
                    <div className="px-4 py-3 bg-[var(--surface)]/60 border-b border-[var(--rule)]">
                      <div className="text-[13px] font-bold text-ink">検索KW別 流入 TOP{keywords.length}（{targetYM}）</div>
                      <div className="text-[11px] text-ink-muted mt-0.5">楽天検索からの流入を KW 単位で集計。順位対策やページ KW の見直し起点に。</div>
                    </div>
                    <table className="w-full text-[13px]">
                      <thead>
                        <tr className="bg-[var(--surface)]/40 text-ink-muted">
                          <th className="py-2.5 pl-5 pr-3 text-left eyebrow font-bold w-[40px]">#</th>
                          <th className="py-2.5 px-3 text-left eyebrow font-bold">検索キーワード</th>
                          <th className="py-2.5 px-3 text-right eyebrow font-bold w-[120px]">アクセス</th>
                          <th className="py-2.5 pl-3 pr-5 text-right eyebrow font-bold w-[140px]">楽天検索リンク</th>
                        </tr>
                      </thead>
                      <tbody>
                        {keywords.map((k, i) => (
                          <tr key={k.keyword + i} className="border-t border-[var(--rule)]">
                            <td className="py-3 pl-5 pr-3 num text-ink-muted font-bold">{i + 1}</td>
                            <td className="py-3 px-3 text-ink">{k.keyword}</td>
                            <td className="py-3 px-3 text-right num text-[13px] font-bold text-ink">{k.access.toLocaleString("ja-JP")}</td>
                            <td className="py-3 pl-3 pr-5 text-right">
                              <a href={`https://search.rakuten.co.jp/search/mall/${encodeURIComponent(k.keyword)}/`} target="_blank" rel="noopener noreferrer" className="text-[12px] font-bold text-[var(--orange)] hover:underline">
                                楽天で検索 →
                              </a>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })()}
        </section>

        {/* 05 — 店長メモ */}
        <section>
          <ChannelMemoBox channel="seo" yearMonth={targetYM} />
        </section>
      </div>
    </>
  );
}
