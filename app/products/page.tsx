import { Fragment } from "react";
import Link from "next/link";
import { PageHeader, SectionHeader } from "@/components/PageHeader";
import { ContributionBar } from "@/components/ContributionBar";
import { AiCommentBox } from "@/components/ui/AiCommentBox";
import { AiReportSections } from "@/components/ui/AiReportSections";
import { YoyChip } from "@/components/ui/YoyChip";
import { getYearMonthsWithYoY } from "@/lib/analysis/store";
import { getDeclineTopList, getGrowthTopList, getProductCompares, buildProductsSummary } from "@/lib/analysis/products";
import { getReasonLabels, getGrowthLabels } from "@/lib/analysis/productReasons";
import { ProductYoyMicro } from "@/components/ProductYoyMicro";
import { YoyDeltaBars } from "@/components/YoyDeltaBars";
import { getKeyProductsCompare, getStoppedKeyProducts } from "@/lib/analysis/keyProductsCompare";
import { STORE_DISPLAY_NAME, STORE_RAKUTEN_CODE } from "@/lib/storeConfig";
import { cn, formatYen, formatYenFull, formatPct, sanitizeProductName } from "@/lib/utils";

type SearchParams = Promise<{ ym?: string }>;
const STORE_ID = 1;

function ReasonChip({ label, color }: { label: string; color: "red" | "amber" | "green" | "gray" }) {
  const cls = {
    red: "bg-[var(--red-soft)] text-[var(--red-deep)] border-[var(--red)]/30",
    amber: "bg-[var(--amber-soft)] text-[var(--amber-deep)] border-[var(--amber)]/30",
    green: "bg-[var(--green-soft)] text-[var(--green-deep)] border-[var(--green)]/30",
    gray: "bg-[var(--surface)] text-ink-soft border-[var(--rule-strong)]",
  }[color];
  return (
    <span className={cn("inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold border whitespace-nowrap", cls)}>
      {label}
    </span>
  );
}

/** 主力商品の昨対一覧：1指標を「2025 / 2026 / 前年対比」の3セルで表示（your-scraper 商品別と同形式）。 */
function TriCell({
  prev,
  cur,
  yoy,
  fmt,
  suffix = "",
}: {
  prev: number;
  cur: number;
  yoy: number | null;
  fmt: (n: number) => string;
  suffix?: string;
}) {
  return (
    <>
      <td className="py-2.5 px-2 text-right num text-[11px] text-ink-soft whitespace-nowrap">
        {fmt(prev)}{suffix && <span className="text-[9px] text-ink-faint ml-0.5">{suffix}</span>}
      </td>
      <td className="py-2.5 px-2 text-right num text-[12px] font-bold text-ink whitespace-nowrap">
        {fmt(cur)}{suffix && <span className="text-[9px] text-ink-muted ml-0.5">{suffix}</span>}
      </td>
      <td className="py-2.5 px-2 text-right"><YoyChip variant="pill" value={yoy} /></td>
    </>
  );
}

export default async function ProductsPage({ searchParams }: { searchParams: SearchParams }) {
  const { ym: ymParam } = await searchParams;
  const available = getYearMonthsWithYoY(STORE_ID);
  const targetYM = ymParam || available[0];
  if (!targetYM) return <div className="p-10">昨対比較可能な月がありません</div>;

  // 下落 TOP10 + 上昇 TOP10
  const { items: declineItems, totalDecline } = getDeclineTopList(STORE_ID, targetYM, 1.0, 10);
  const { items: growthItems, totalGrowth } = getGrowthTopList(STORE_ID, targetYM, 10);
  const stopped = getStoppedKeyProducts(STORE_ID, targetYM);
  const keyCompare = getKeyProductsCompare(STORE_ID, targetYM);

  // 下落商品比率：当年に売上のある商品のうち、昨対で売上が減った商品の割合
  const allCompares = getProductCompares(STORE_ID, targetYM);
  const comparable = allCompares.filter((p) => p.thisYear.sales > 0 || p.lastYear.sales > 0);
  const decliningCount = allCompares.filter((p) => p.delta.sales < 0).length;
  const growingCount = allCompares.filter((p) => p.delta.sales > 0).length;
  const declineRatio = comparable.length === 0 ? 0 : decliningCount / comparable.length;

  // 00 サマリー（フレームワーク：良/悪/原因/打ち手）
  const summary = buildProductsSummary(STORE_ID, targetYM, stopped.length);

  let cum = 0;
  const declineRows = declineItems.map((p) => {
    cum += p.delta.sales;
    return { ...p, cumCoverage: totalDecline === 0 ? 0 : Math.abs(cum / totalDecline) };
  });
  let cumG = 0;
  const growthRows = growthItems.map((p) => {
    cumG += p.delta.sales;
    return { ...p, cumCoverage: totalGrowth === 0 ? 0 : cumG / totalGrowth };
  });

  return (
    <>
      <PageHeader
        eyebrow={`Products · ${STORE_DISPLAY_NAME}`}
        title={`個別商品 ${targetYM.replace("-", "年")}月`}
        periodLabel={targetYM}
        comparisonLabel="比較：前年同月"
        right={
          <div className="flex gap-1.5">
            {available.map((ym) => (
              <Link
                key={ym}
                href={`/products?ym=${ym}`}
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
        }
      />

      <div className="px-8 py-8 space-y-8">
        {/* 00 — AI 商品群分析リポート */}
        <section>
          <AiCommentBox tone={summary.report.tone} title="AI 商品群分析リポート" headline={summary.report.headline}>
            <AiReportSections sections={summary.report.sections} />
          </AiCommentBox>
        </section>

        {/* 00b — 販売停止/在庫切れアラート（最優先） */}
        {stopped.length > 0 && (
          <section>
            <AiCommentBox tone="alert" title="販売停止/在庫切れ疑い">
              <p className="text-[14px] font-bold text-ink mb-2">
                主力商品のうち <span className="num text-[var(--red-deep)]">{stopped.length} 商品</span> でアクセスが完全にゼロです。
              </p>
              <ul className="space-y-1.5">
                {stopped.map((p) => (
                  <li key={p.product_id} className="flex items-center justify-between bg-paper rounded-md px-3 py-2 border border-[var(--red)]/20">
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] text-ink font-medium line-clamp-1">{sanitizeProductName(p.name) || p.product_code}</div>
                      <div className="num text-[11px] text-ink-muted">{p.product_code}</div>
                    </div>
                    <a
                      href={`https://item.rakuten.co.jp/${STORE_RAKUTEN_CODE}/${p.product_code}/`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 text-[12px] font-bold text-[var(--orange)] hover:underline"
                    >
                      楽天で在庫確認 →
                    </a>
                  </li>
                ))}
              </ul>
            </AiCommentBox>
          </section>
        )}

        {/* 01 — 主力商品の昨対一覧 */}
        <section>
          <SectionHeader
            eyebrow="01"
            title={`主力商品の昨対一覧（${keyCompare.products.length}商品）`}
            hint={`${keyCompare.reason}。${keyCompare.isEarlyMonthFallback ? `※ 月初のため ${keyCompare.sourceMonth} の主力商品で代替表示中。` : ""}`}
          />
          <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-x-auto">
            <table className="w-full text-[12px] min-w-[980px]">
              <thead>
                <tr className="bg-[var(--surface)]/80 text-ink-muted">
                  <th rowSpan={2} className="py-2 pl-5 pr-3 text-left eyebrow font-bold align-bottom">商品</th>
                  {["売上", "販売件数", "アクセス", "CVR", "客単価"].map((g) => (
                    <th key={g} colSpan={3} className="py-2 px-2 text-center eyebrow font-bold border-l border-[var(--rule)]">{g}</th>
                  ))}
                  <th rowSpan={2} className="py-2 px-2 text-right eyebrow font-bold align-bottom border-l border-[var(--rule)]">新規</th>
                  <th rowSpan={2} className="py-2 pl-2 pr-5 text-right eyebrow font-bold align-bottom">リピート</th>
                </tr>
                <tr className="bg-[var(--surface)]/50 text-ink-faint text-[10px]">
                  {["売上", "販売件数", "アクセス", "CVR", "客単価"].map((g) => (
                    <Fragment key={g}>
                      <th className="py-1.5 px-2 text-right font-semibold border-l border-[var(--rule)]">2025</th>
                      <th className="py-1.5 px-2 text-right font-semibold">2026</th>
                      <th className="py-1.5 px-2 text-right font-semibold">前年比</th>
                    </Fragment>
                  ))}
                </tr>
              </thead>
              <tbody>
                {keyCompare.products.map((p) => (
                  <tr key={p.product_id} className="border-t border-[var(--rule)]">
                    <td className="py-2.5 pl-5 pr-3">
                      <Link href={`/products/${encodeURIComponent(p.product_code)}?ym=${targetYM}`} className="block hover:text-[var(--orange)]">
                        <div className="line-clamp-1 max-w-[240px] text-ink font-medium">{sanitizeProductName(p.name) || p.product_code}</div>
                        <div className="num text-[10px] text-ink-muted">{p.product_code}</div>
                      </Link>
                    </td>
                    <TriCell prev={p.lastYear.sales} cur={p.sales} yoy={p.yoy_sales} fmt={formatYen} suffix="円" />
                    <TriCell prev={p.lastYear.orders} cur={p.orders} yoy={p.yoy_orders} fmt={(n) => n.toLocaleString("ja-JP")} />
                    <TriCell prev={p.lastYear.access} cur={p.access} yoy={p.yoy_access} fmt={(n) => n.toLocaleString("ja-JP")} />
                    <TriCell prev={p.lastYear.cvr} cur={p.cvr} yoy={p.yoy_cvr} fmt={(n) => (n * 100).toFixed(2)} suffix="%" />
                    <TriCell prev={p.lastYear.avg_price} cur={p.avg_price} yoy={p.yoy_avg_price} fmt={formatYen} suffix="円" />
                    <td className="py-2.5 px-2 text-right num text-[12px] text-ink-soft border-l border-[var(--rule)]">{p.new_orders ?? "—"}</td>
                    <td className="py-2.5 pl-2 pr-5 text-right num text-[12px] text-ink-soft">{p.repeat_orders ?? "—"}</td>
                  </tr>
                ))}
                {keyCompare.products.length === 0 && (
                  <tr><td colSpan={18} className="text-center py-10 text-ink-muted">主力商品が判定できませんでした</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* 02 — 商品群 KPI（昨対の良し悪しを4カードで） */}
        <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <SumBox label="昨年同月より減った売上の合計" value={`▲${formatYen(Math.abs(totalDecline))}`} unit="円" tone="red" caption={`${decliningCount} 商品が下落`} />
          <SumBox label="昨年同月より増えた売上の合計" value={`+${formatYen(totalGrowth)}`} unit="円" tone="navy" caption={`${growingCount} 商品が上昇`} />
          <SumBox
            label="売上が減った商品の比率"
            value={formatPct(declineRatio, 0)}
            unit=""
            tone={declineRatio >= 0.5 ? "red" : "navy"}
            caption={`比較可能 ${comparable.length} 商品中 ${decliningCount} 商品`}
          />
          <SumBox
            label="差し引き 昨対合計"
            value={`${totalGrowth + totalDecline >= 0 ? "+" : "▲"}${formatYen(Math.abs(totalGrowth + totalDecline))}`}
            unit="円"
            tone={totalGrowth + totalDecline >= 0 ? "navy" : "red"}
            caption="上昇 − 下落の差し引き"
          />
        </section>

        {/* 03 — 下落寄与 TOP10 + 上昇寄与 TOP10（左右並列） */}
        <section>
          <SectionHeader
            eyebrow="03"
            title="昨対 寄与トップ商品（下落 / 上昇 各TOP10）"
            hint="左：下落寄与の大きい順に TOP10、悪化理由ラベル付き。右：上昇寄与の大きい順に TOP10、成功要因を特定する起点。"
          />
          {/* 昨対 売上差グラフ（下落=赤／上昇=緑）。各商品が前年同月からどれだけ動いたかを一望 */}
          <div className="bg-paper border border-[var(--rule)] rounded-lg p-4 mb-4">
            <div className="text-[12px] font-bold text-ink mb-0.5">昨対 売上差（主力商品・上昇＝緑／下落＝赤）</div>
            <div className="text-[11px] text-ink-muted mb-2">前年同月から売上をどれだけ伸ばした／落としたか（万円）。緑＝増加、赤＝減少。</div>
            <YoyDeltaBars
              items={[
                ...growthRows.map((p) => ({ name: sanitizeProductName(p.name) || p.product_code, code: p.product_code, delta: p.delta.sales })),
                ...declineRows.map((p) => ({ name: sanitizeProductName(p.name) || p.product_code, code: p.product_code, delta: p.delta.sales })),
              ]}
            />
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {/* 下落 TOP10 */}
            <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
              <div className="px-4 py-3 bg-[var(--red-soft)]/60 border-b border-[var(--rule)]">
                <div className="text-[13px] font-bold text-[var(--red-deep)]">▼ 下落寄与トップ商品 TOP10</div>
                <div className="text-[11px] text-ink-muted mt-0.5">合計 ▲{formatYen(Math.abs(totalDecline))}円（{decliningCount}商品中、上位10件で {formatPct(declineRows.length > 0 ? declineRows[declineRows.length - 1].cumCoverage : 0, 0)}）</div>
              </div>
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="bg-[var(--surface)]/60 text-ink-muted">
                    <th className="py-2.5 pl-4 pr-2 text-left eyebrow font-bold w-[28px]">#</th>
                    <th className="py-2.5 px-2 text-left eyebrow font-bold">商品 / 悪化理由</th>
                    <th className="py-2.5 px-2 text-right eyebrow font-bold w-[100px]">下落額</th>
                    <th className="py-2.5 px-2 text-right eyebrow font-bold w-[60px]">寄与</th>
                    <th className="py-2.5 pl-2 pr-4 text-right eyebrow font-bold w-[80px]">詳細</th>
                  </tr>
                </thead>
                <tbody>
                  {declineRows.map((p, i) => {
                    const contribution = totalDecline === 0 ? 0 : Math.abs(p.delta.sales / totalDecline);
                    const reasons = getReasonLabels(p);
                    return (
                      <tr key={p.product_id} className="border-t border-[var(--rule)] hover:bg-[var(--paper-warm)]/50">
                        <td className="py-3 pl-4 pr-2 num text-ink-muted font-bold align-top">{i + 1}</td>
                        <td className="py-3 px-2 align-top">
                          <Link href={`/products/${encodeURIComponent(p.product_code)}?ym=${targetYM}`} className="block hover:text-[var(--orange)]">
                            <div className="line-clamp-1 text-ink font-medium">{sanitizeProductName(p.name) || p.product_code}</div>
                            <div className="num text-[10px] text-ink-faint mt-0.5">{p.product_code}</div>
                          </Link>
                          {reasons.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1.5">
                              {reasons.slice(0, 3).map((r, idx) => (
                                <ReasonChip key={idx} label={r.label} color={r.color} />
                              ))}
                            </div>
                          )}
                          {/* 4指標 YoY ミニ表示 */}
                          <ProductYoyMicro p={p} />
                        </td>
                        <td className="py-3 px-2 text-right align-top num text-[13px] font-bold text-[var(--red-deep)]">
                          ▲{formatYen(Math.abs(p.delta.sales))}
                        </td>
                        <td className="py-3 px-2 text-right align-top num text-[12px] text-ink-soft">{formatPct(contribution, 0)}</td>
                        <td className="py-3 pl-2 pr-4 text-right align-top">
                          <Link
                            href={`/products/${encodeURIComponent(p.product_code)}?ym=${targetYM}`}
                            className="inline-flex items-center gap-1 text-[11.5px] font-bold text-[var(--orange)] hover:underline whitespace-nowrap"
                          >
                            詳細 →
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                  {declineRows.length === 0 && (
                    <tr><td colSpan={5} className="text-center py-8 text-ink-muted text-[12px]">下落商品はありません</td></tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* 上昇 TOP10 */}
            <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
              <div className="px-4 py-3 bg-[var(--green-soft)]/60 border-b border-[var(--rule)]">
                <div className="text-[13px] font-bold text-[var(--green-deep)]">▲ 上昇寄与トップ商品 TOP10</div>
                <div className="text-[11px] text-ink-muted mt-0.5">合計 +{formatYen(totalGrowth)}円（{growingCount}商品中、上位10件で {formatPct(growthRows.length > 0 ? growthRows[growthRows.length - 1].cumCoverage : 0, 0)}）</div>
              </div>
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="bg-[var(--surface)]/60 text-ink-muted">
                    <th className="py-2.5 pl-4 pr-2 text-left eyebrow font-bold w-[28px]">#</th>
                    <th className="py-2.5 px-2 text-left eyebrow font-bold">商品 / 成功要因</th>
                    <th className="py-2.5 px-2 text-right eyebrow font-bold w-[100px]">上昇額</th>
                    <th className="py-2.5 px-2 text-right eyebrow font-bold w-[60px]">寄与</th>
                    <th className="py-2.5 pl-2 pr-4 text-right eyebrow font-bold w-[80px]">詳細</th>
                  </tr>
                </thead>
                <tbody>
                  {growthRows.map((p, i) => {
                    const contribution = totalGrowth === 0 ? 0 : p.delta.sales / totalGrowth;
                    const reasons = getGrowthLabels(p);
                    return (
                      <tr key={p.product_id} className="border-t border-[var(--rule)] hover:bg-[var(--paper-warm)]/50">
                        <td className="py-3 pl-4 pr-2 num text-ink-muted font-bold align-top">{i + 1}</td>
                        <td className="py-3 px-2 align-top">
                          <Link href={`/products/${encodeURIComponent(p.product_code)}?ym=${targetYM}`} className="block hover:text-[var(--orange)]">
                            <div className="line-clamp-1 text-ink font-medium">{sanitizeProductName(p.name) || p.product_code}</div>
                            <div className="num text-[10px] text-ink-faint mt-0.5">{p.product_code}</div>
                          </Link>
                          {reasons.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1.5">
                              {reasons.slice(0, 3).map((r, idx) => (
                                <ReasonChip key={idx} label={r.label} color={r.color} />
                              ))}
                            </div>
                          )}
                          {/* 4指標 YoY ミニ表示 */}
                          <ProductYoyMicro p={p} />
                        </td>
                        <td className="py-3 px-2 text-right align-top num text-[13px] font-bold text-[var(--green-deep)]">
                          +{formatYen(p.delta.sales)}
                        </td>
                        <td className="py-3 px-2 text-right align-top num text-[12px] text-ink-soft">{formatPct(contribution, 0)}</td>
                        <td className="py-3 pl-2 pr-4 text-right align-top">
                          <Link
                            href={`/products/${encodeURIComponent(p.product_code)}?ym=${targetYM}`}
                            className="inline-flex items-center gap-1 text-[11.5px] font-bold text-[var(--orange)] hover:underline whitespace-nowrap"
                          >
                            詳細 →
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                  {growthRows.length === 0 && (
                    <tr><td colSpan={5} className="text-center py-8 text-ink-muted text-[12px]">上昇商品はありません</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}

function SumBox({
  label,
  value,
  unit,
  tone,
  caption,
}: {
  label: string;
  value: string;
  unit: string;
  tone: "red" | "navy" | "gray";
  caption?: string;
}) {
  const toneCls = {
    red: "text-[var(--red-deep)]",
    navy: "text-[var(--navy)]",
    gray: "text-ink-soft",
  }[tone];
  return (
    <div className="bg-paper border border-[var(--rule)] rounded-lg p-4">
      <div className="text-[12px] font-bold text-ink-muted leading-tight">{label}</div>
      <div className="flex items-baseline gap-1 mt-2">
        <span className={cn("num text-[24px] font-bold leading-none", toneCls)}>{value}</span>
        {unit && <span className="text-[12px] text-ink-muted">{unit}</span>}
      </div>
      {caption && <div className="text-[11px] text-ink-muted mt-1">{caption}</div>}
    </div>
  );
}
