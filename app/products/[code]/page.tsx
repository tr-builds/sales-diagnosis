import Link from "next/link";
import { PageHeader, SectionHeader } from "@/components/PageHeader";
import { ProductAnalysisCard } from "@/components/ProductAnalysisCard";
import { ProductFactorChart } from "@/components/ProductFactorChart";
import { ProductYoYBars } from "@/components/ProductYoYBars";
import { ChannelBreakdownPanel } from "@/components/ChannelBreakdownPanel";
import { PriceHistoryChart } from "@/components/charts/PriceHistoryChart";
import { getProductByCode } from "@/lib/analysis/products";
import { getProductChannelBreakdown } from "@/lib/analysis/channels";
import { buildProductAnalysis } from "@/lib/analysis/productSummary";
import { getKeywordsByProduct } from "@/lib/analysis/rppKeyword";
import { getProductPriceHistory, priceChangeInsight } from "@/lib/analysis/priceHistory";
import { formatYen, formatYenFull, formatPct, formatYoY, sanitizeProductName, cn } from "@/lib/utils";

type Params = Promise<{ code: string }>;
type SearchParams = Promise<{ ym?: string }>;
const STORE_ID = 1;

export default async function ProductDetailPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { code } = await params;
  const { ym: ymParam } = await searchParams;
  if (!ymParam) return <div className="p-10">ym が必要です</div>;

  const decoded = decodeURIComponent(code);
  const product = getProductByCode(STORE_ID, decoded, ymParam);
  if (!product) {
    return (
      <div className="p-10">
        <Link href={`/products?ym=${ymParam}`} className="text-[12px] text-[var(--orange)] underline">
          ← 一覧へ戻る
        </Link>
        <p className="mt-4">商品が見つかりません: {decoded}</p>
      </div>
    );
  }

  const channels = getProductChannelBreakdown(STORE_ID, decoded, ymParam);
  const analysis = buildProductAnalysis(product, channels);
  const priceHistory = getProductPriceHistory(STORE_ID, decoded);
  const priceInsight = priceChangeInsight(priceHistory);
  const cleanName = sanitizeProductName(product.name) || product.product_code;
  // C-3: この商品の KW別 RPP パフォーマンス
  const kwPerformance = getKeywordsByProduct(STORE_ID, decoded, ymParam);

  return (
    <>
      <PageHeader
        title={cleanName}
        periodLabel={ymParam}
        comparisonLabel="比較：前年同月"
        right={
          <Link
            href={`/products?ym=${ymParam}`}
            className="text-[12px] text-ink-muted hover:text-ink underline underline-offset-2"
          >
            ← 一覧へ
          </Link>
        }
      />

      <div className="px-8 py-8 space-y-10">
        {/* 00 — AI分析（商品単位） */}
        <section>
          <SectionHeader eyebrow="00" title="商品の状態（AI 分析）" hint={`管理番号: ${product.product_code}${product.category ? ` ・ ${product.category}` : ""}`} />
          <ProductAnalysisCard analysis={analysis} />
        </section>

        {/* 01 — 主要KPI（昨対バーチャート + 解説コメント） */}
        <section>
          <SectionHeader eyebrow="01" title="主要KPIの昨対比較" hint="今期（紺）と昨年（グレー）を縦バーで比較。グラフ下に各指標の昨対変化を解説。" />
          <div className="grid lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 bg-paper border border-[var(--rule)] rounded-lg p-5">
              <ProductYoYBars thisYear={product.thisYear} lastYear={product.lastYear} />
              {/* グラフ下のコメント */}
              {(() => {
                const ratio = (a: number, b: number) => b === 0 ? null : (a - b) / b;
                const items = [
                  { label: "売上", yoy: ratio(product.thisYear.sales, product.lastYear.sales), key: "sales" as const },
                  { label: "アクセス", yoy: ratio(product.thisYear.access, product.lastYear.access), key: "access" as const },
                  { label: "CVR", yoy: ratio(product.thisYear.cvr, product.lastYear.cvr), key: "cvr" as const },
                  { label: "客単価", yoy: ratio(product.thisYear.avg_price, product.lastYear.avg_price), key: "price" as const },
                ];
                const drivers = [
                  { key: "access", abs: Math.abs(product.delta.accessEffect) },
                  { key: "cvr", abs: Math.abs(product.delta.cvrEffect) },
                  { key: "price", abs: Math.abs(product.delta.priceEffect) },
                ].sort((a, b) => b.abs - a.abs);
                const topKey = drivers[0]?.abs > 0 ? drivers[0].key : null;
                const topItem = items.find((it) => it.key === topKey);
                return (
                  <div className="mt-4 pt-4 border-t border-[var(--rule)] space-y-2">
                    <div className="flex flex-wrap gap-2">
                      {items.map((it) => {
                        if (it.yoy == null) {
                          return (
                            <span key={it.label} className="px-2.5 py-1 rounded text-[11.5px] bg-[var(--surface)]/60 text-ink-faint">
                              {it.label} —
                            </span>
                          );
                        }
                        const isLarge = Math.abs(it.yoy) >= 0.05;
                        const isUp = it.yoy >= 0;
                        const cls = !isLarge ? "bg-[var(--surface)]/60 text-ink-muted"
                                  : isUp ? "bg-[var(--green-soft)]/60 text-[var(--green-deep)]"
                                  : "bg-[var(--red-soft)]/60 text-[var(--red-deep)]";
                        const arrow = !isLarge ? "—" : isUp ? "▲" : "▼";
                        const isKey = topKey === it.key;
                        return (
                          <span key={it.label} className={`px-2.5 py-1 rounded text-[11.5px] font-bold num ${cls} ${isKey ? "ring-1 ring-ink/30" : ""}`}>
                            {it.label} {arrow}{Math.abs(it.yoy * 100).toFixed(1)}%{isKey ? "（主因）" : ""}
                          </span>
                        );
                      })}
                    </div>
                    <p className="text-[12px] text-ink-soft leading-relaxed">
                      {topItem && topItem.yoy != null ? (
                        <>
                          <strong className="text-ink font-bold">{topItem.label}</strong> の{topItem.yoy >= 0 ? "増加" : "低下"}（{topItem.yoy >= 0 ? "▲" : "▼"}{Math.abs(topItem.yoy * 100).toFixed(1)}%）が売上昨対の最大要因。
                          {product.delta.sales >= 0
                            ? "他指標の影響を差し引いても上振れで着地。"
                            : "他指標の補填効果が十分でなく下振れで着地。"}
                        </>
                      ) : (
                        "各指標とも昨対横ばいで安定。"
                      )}
                    </p>
                  </div>
                );
              })()}
            </div>
            <div className="bg-paper border border-[var(--rule)] rounded-lg p-5">
              <div className="eyebrow">数値詳細</div>
              <table className="w-full mt-2 text-[12px]">
                <thead>
                  <tr className="text-ink-muted">
                    <th className="text-left py-1.5 font-medium">指標</th>
                    <th className="text-right py-1.5 font-medium">昨年</th>
                    <th className="text-right py-1.5 font-medium">今期</th>
                    <th className="text-right py-1.5 font-medium">昨対</th>
                  </tr>
                </thead>
                <tbody>
                  <Row label="売上"     ly={formatYen(product.lastYear.sales)}     ty={formatYen(product.thisYear.sales)}     yoy={formatYoY(product.thisYear.sales, product.lastYear.sales)} />
                  <Row label="アクセス" ly={product.lastYear.access.toLocaleString("ja-JP")} ty={product.thisYear.access.toLocaleString("ja-JP")} yoy={formatYoY(product.thisYear.access, product.lastYear.access)} />
                  <Row label="CVR"      ly={formatPct(product.lastYear.cvr, 2)}    ty={formatPct(product.thisYear.cvr, 2)}    yoy={formatYoY(product.thisYear.cvr, product.lastYear.cvr)} />
                  <Row label="客単価"   ly={formatYen(product.lastYear.avg_price)} ty={formatYen(product.thisYear.avg_price)} yoy={formatYoY(product.thisYear.avg_price, product.lastYear.avg_price)} />
                  <Row label="注文件数" ly={String(product.lastYear.orders)}       ty={String(product.thisYear.orders)}       yoy={formatYoY(product.thisYear.orders, product.lastYear.orders)} />
                  <Row label="レビュー" ly={product.lastYear.review_count?.toString() ?? "—"} ty={product.thisYear.review_count?.toString() ?? "—"} yoy="—" />
                  <Row label="★平均"   ly={product.lastYear.review_score?.toFixed(2) ?? "—"}   ty={product.thisYear.review_score?.toFixed(2) ?? "—"}   yoy="—" />
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* 02 — 要素別寄与（横バーチャート） */}
        <section>
          <SectionHeader
            eyebrow="02"
            title="売上変化の要素別寄与"
            hint="アクセス × CVR × 客単価 の積を分解。赤=マイナス、緑=プラス。"
          />
          <div className="bg-paper border border-[var(--rule)] rounded-lg p-5">
            <ProductFactorChart
              accessEffect={product.delta.accessEffect}
              cvrEffect={product.delta.cvrEffect}
              priceEffect={product.delta.priceEffect}
            />
            <div className="mt-2 text-[12px] text-ink-muted text-center">
              <span className="font-bold text-ink">{cleanName}</span>
              の売上は昨対
              <span className={product.delta.sales >= 0 ? "text-green font-bold mx-1" : "text-red font-bold mx-1"}>
                {product.delta.sales >= 0 ? "+" : "▲"}{formatYenFull(Math.abs(product.delta.sales))}
              </span>
              の変化。上記3要素の合計が一致します。
            </div>
          </div>
        </section>

        {/* 03 — チャネル別比較 */}
        <section>
          <SectionHeader
            eyebrow="03"
            title="チャネル別比較"
            hint="商品全体 ／ 広告（RPP）／ アフィリエイト ／ SEO・その他（残差）の4チャネルで、どこに最も差異が出ているかを把握。"
          />
          <ChannelBreakdownPanel data={channels} productCode={product.product_code} />
        </section>

        {/* 04 — 価格履歴 */}
        {priceHistory.length > 0 && (
          <section>
            <SectionHeader
              eyebrow="04"
              title="価格履歴（SKU単位の最大値）"
              hint={priceInsight ?? "直近の価格スナップショット。価格変更があった場合はCVR・客単価変化と関連付けて確認。"}
            />
            <div className="bg-paper border border-[var(--rule)] rounded-lg p-5">
              {(() => {
                const latest = priceHistory[0]; // DESC 並びで先頭が最新
                const prices = priceHistory.map((p) => p.price);
                const minP = Math.min(...prices);
                const maxP = Math.max(...prices);
                return (
                  <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1 mb-4">
                    <div>
                      <span className="eyebrow text-ink-muted">直近価格</span>
                      <span className="num text-[20px] font-bold text-ink ml-2">
                        {latest.price.toLocaleString("ja-JP")}<span className="text-[11px] text-ink-muted ml-0.5">円</span>
                      </span>
                    </div>
                    <div className="text-[12px] text-ink-muted num">
                      期間内レンジ {minP.toLocaleString("ja-JP")} 〜 {maxP.toLocaleString("ja-JP")} 円
                      {minP === maxP && <span className="ml-1 text-ink-faint">（変動なし）</span>}
                    </div>
                  </div>
                );
              })()}
              <PriceHistoryChart data={priceHistory} />
            </div>
          </section>
        )}

        {/* 05 — この商品の KW別 RPP パフォーマンス（C-3） */}
        {kwPerformance.length > 0 && (
          <section>
            <SectionHeader
              eyebrow={priceHistory.length > 0 ? "05" : "04"}
              title={`この商品の KW別 RPP パフォーマンス（${kwPerformance.length}件）`}
              hint="RPP でこの商品に紐付いた KW 別の実績。ROAS が低い KW は停止 or 入札を下げて効率改善。"
            />
            <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="bg-[var(--surface)]/80 text-ink-muted">
                    <th className="py-3 pl-5 pr-3 text-left eyebrow font-bold">キーワード</th>
                    <th className="py-3 px-3 text-right eyebrow font-bold w-[80px]">上限CPC</th>
                    <th className="py-3 px-3 text-right eyebrow font-bold w-[80px]">クリック</th>
                    <th className="py-3 px-3 text-right eyebrow font-bold w-[100px]">広告費</th>
                    <th className="py-3 px-3 text-right eyebrow font-bold w-[100px]">売上</th>
                    <th className="py-3 px-3 text-right eyebrow font-bold w-[60px]">件数</th>
                    <th className="py-3 px-3 text-right eyebrow font-bold w-[60px]">CVR</th>
                    <th className="py-3 pl-3 pr-5 text-right eyebrow font-bold w-[80px]">ROAS</th>
                  </tr>
                </thead>
                <tbody>
                  {kwPerformance.map((r) => (
                    <tr key={r.keyword} className="border-t border-[var(--rule)] hover:bg-[var(--paper-warm)]">
                      <td className="py-3 pl-5 pr-3 text-ink text-[13px]">{r.keyword}</td>
                      <td className="py-3 px-3 text-right num text-[12px]">{r.bid_price != null ? `¥${r.bid_price}` : "—"}</td>
                      <td className="py-3 px-3 text-right num text-[12px]">{r.clicks.toLocaleString("ja-JP")}</td>
                      <td className="py-3 px-3 text-right num text-[12px]">¥{formatYen(r.cost)}</td>
                      <td className="py-3 px-3 text-right num text-[13px] font-bold text-ink">¥{formatYen(r.sales)}</td>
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
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* 06 — 次のドリルダウン */}
        <section>
          <SectionHeader eyebrow={priceHistory.length > 0 ? (kwPerformance.length > 0 ? "06" : "05") : (kwPerformance.length > 0 ? "05" : "04")} title="次のドリルダウン" />
          <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
            <Link
              href={`/ads?product=${encodeURIComponent(product.product_code)}`}
              className="flex items-center justify-between px-5 py-4 hover:bg-[var(--paper-warm)] border-b border-[var(--rule)] last:border-b-0 transition-colors"
            >
              <div>
                <div className="text-[13px] font-bold text-ink">広告詳細（RPP の AI/KW 分解）</div>
                <p className="mt-0.5 text-[12px] text-ink-muted">この商品の上限CPC・キーワード・ROAS を確認</p>
              </div>
              <span className="text-[12px] font-semibold text-[var(--orange)]">広告詳細へ →</span>
            </Link>
            <Link
              href={`/affiliate`}
              className="flex items-center justify-between px-5 py-4 hover:bg-[var(--paper-warm)] border-b border-[var(--rule)] last:border-b-0 transition-colors"
            >
              <div>
                <div className="text-[13px] font-bold text-ink">アフィリエイト分析（商品×日次）</div>
                <p className="mt-0.5 text-[12px] text-ink-muted">アフィリ経由売上の日次変動とバズ検知</p>
              </div>
              <span className="text-[12px] font-semibold text-[var(--orange)]">アフィリ分析へ →</span>
            </Link>
          </div>
        </section>
      </div>
    </>
  );
}

function Row({ label, ly, ty, yoy }: { label: string; ly: string; ty: string; yoy: string }) {
  const neg = yoy.startsWith("▲");
  const pos = yoy.startsWith("+");
  const color = neg ? "text-red" : pos ? "text-green" : "text-ink-muted";
  return (
    <tr className="border-b border-[var(--rule)] last:border-b-0">
      <td className="py-2 text-ink-soft font-medium">{label}</td>
      <td className="py-2 text-right num text-ink-muted">{ly}</td>
      <td className="py-2 text-right num text-ink font-bold">{ty}</td>
      <td className={"py-2 text-right num font-bold " + color}>{yoy}</td>
    </tr>
  );
}
