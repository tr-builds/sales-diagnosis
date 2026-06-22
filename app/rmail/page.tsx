import Link from "next/link";
import { PageHeader, SectionHeader } from "@/components/PageHeader";
import { KpiCard } from "@/components/KpiCard";
import { RmailCompareChart } from "@/components/RmailCompareChart";
import { getYearMonthsWithYoY } from "@/lib/analysis/store";
import { getRmailMonthlyCompare, type RmailMetrics } from "@/lib/analysis/channels";
import { AiCommentBox } from "@/components/ui/AiCommentBox";
import { AiReportSections } from "@/components/ui/AiReportSections";
import { YoyChip } from "@/components/ui/YoyChip";
import { STORE_DISPLAY_NAME } from "@/lib/storeConfig";
import { cn, formatYen, formatYenFull } from "@/lib/utils";

type SearchParams = Promise<{ ym?: string }>;
const STORE_ID = 1;

type RmailYoy = ReturnType<typeof getRmailMonthlyCompare>["yoy"];
function buildRmailReport(ty: RmailMetrics, ly: RmailMetrics, yoy: RmailYoy, targetYM: string): import("@/lib/analysis/reportTypes").AiReport {
  const fy = (v: number) => Math.round(v).toLocaleString("ja-JP");
  const sign = (v: number | null) => v == null ? "—" : `${v >= 0 ? "+" : "▲"}${Math.abs(v * 100).toFixed(1)}%`;
  const salesYoyText = sign(yoy.sales);

  const tone: import("@/lib/analysis/reportTypes").AiReport["tone"] =
    yoy.sales == null ? "info"
    : yoy.sales <= -0.20 ? "alert"
    : yoy.sales < -0.05 ? "warning"
    : yoy.sales >= 0.15 ? "good"
    : "info";

  const headline = `メルマガ売上は昨対 **${salesYoyText}**（今期 ¥${fy(ty.sales)} / 昨年 ¥${fy(ly.sales)}）。配信数 **${ty.sent.toLocaleString("ja-JP")}通**（${sign(yoy.sent)}）、開封率 **${ty.open_rate.toFixed(1)}%**（${sign(yoy.open_rate)}）、転換率 **${ty.conv_rate.toFixed(2)}%**（${sign(yoy.conv_rate)}）。`;

  const sections: import("@/lib/analysis/reportTypes").AiReport["sections"] = [];

  // I. 配信量とリーチ
  sections.push({
    eyebrow: "I",
    heading: "配信量とリーチ",
    paragraphs: [
      `${targetYM} の配信数は **${ty.sent.toLocaleString("ja-JP")}通**（昨年 ${ly.sent.toLocaleString("ja-JP")}通、${sign(yoy.sent)}）、配信回数 **${ty.send_count}回**（昨年 ${ly.send_count}回、${sign(yoy.send_count)}）。`,
      yoy.sent != null && yoy.sent < -0.15
        ? `**配信数が昨対▲15%超**。リスト精査や配信頻度の引き締めの結果なら問題ないが、意図せず減っているなら売上上限が下がる。**1配信あたりのリスト数 × 配信回数** の積で配信量を管理。`
        : yoy.sent != null && yoy.sent > 0.15
          ? `**配信数が昨対+15%超**。配信頻度を上げているが、開封率・転換率が同時に上昇していないと「配信過多による離脱」のリスク。指標バランスを次セクションで確認。`
          : `配信量は概ね前年同水準で安定運用中。`,
    ],
  });

  // II. エンゲージメント（開封率・転換率）
  const engageParas: string[] = [];
  engageParas.push(`開封率は **${ly.open_rate.toFixed(1)}% → ${ty.open_rate.toFixed(1)}%**（${sign(yoy.open_rate)}）。${
    yoy.open_rate != null && yoy.open_rate < -0.05
      ? "開封率が悪化 — **件名の魅力不足、配信タイミングのズレ、リスト疲弊、迷惑メール扱い** のいずれかが原因。件名の A/B テスト、配信時間帯（朝/夜）の検証、件名に絵文字や数字を入れる工夫が有効。"
      : yoy.open_rate != null && yoy.open_rate >= 0.05
        ? "開封率が上昇 — 件名訴求が当たっている。**勝ち件名のパターンを記録・横展開** して再現性を担保。"
        : "開封率は前年同水準。安定運用継続。"
  }`);
  engageParas.push(`転換率（CVR）は **${ly.conv_rate.toFixed(2)}% → ${ty.conv_rate.toFixed(2)}%**（${sign(yoy.conv_rate)}）。${
    yoy.conv_rate != null && yoy.conv_rate < -0.10
      ? "**転換率が昨対▲10%超**。クリックしたが買わない状態が増えている。LP の価格訴求・在庫表示・送料無料ラインを確認、メルマガ専用クーポン併用も検討。"
      : yoy.conv_rate != null && yoy.conv_rate >= 0.10
        ? "**転換率が昨対+10%超**。LP やクーポン設計が機能している。同じ訴求パターンを次月以降も継続。"
        : "転換率は概ね横ばい。"
  }`);
  sections.push({
    eyebrow: "II",
    heading: "エンゲージメント分析（開封・転換）",
    paragraphs: engageParas,
  });

  // III. 売上効率
  const efficiencyParas: string[] = [];
  efficiencyParas.push(`売上/通は **${ly.sales_per_send.toFixed(1)}円 → ${ty.sales_per_send.toFixed(1)}円**（${sign(yoy.sales_per_send)}）。これは「1通あたりの売上効率」を示す指標で、配信規模に依存しない真の質を表す。${
    ty.sales_per_send >= 30 ? " 30円以上の良水準。"
    : ty.sales_per_send >= 10 ? " 10-30円の標準水準。"
    : " **10円未満の低水準** — 配信品質を疑い、セグメント配信（購買履歴に基づく配信先絞り込み）の検討が必要。"
  }`);
  efficiencyParas.push(`売上合計は **¥${fy(ty.sales)}**（昨対 ${salesYoyText}）。配信数 × 開封率 × CVR × 客単価 のどこが落ちたかは前の II セクションで分解されている。`);
  sections.push({
    eyebrow: "III",
    heading: "売上効率",
    paragraphs: efficiencyParas,
  });

  // IV. ネクストアクション
  const actionParas: string[] = [];
  if (yoy.open_rate != null && yoy.open_rate < -0.05) {
    actionParas.push(`**① 開封率対策**：件名の見直し（具体性・数字・絵文字）、配信時間帯の変更（朝7時 / 夜21時）、件名 A/B テストの実施。来月までに 3〜5パターン試して勝ち件名を特定。`);
  }
  if (yoy.conv_rate != null && yoy.conv_rate < -0.10) {
    actionParas.push(`**② 転換率対策**：LP の価格表示・送料無料ライン・在庫表示・レビュー件数を確認。メルマガ専用クーポン（5%OFF等）を併用して背中を押す。`);
  }
  if (ty.sales_per_send < 10) {
    actionParas.push(`**③ 配信品質対策**：一斉配信から **セグメント配信**（購買履歴に基づくリスト絞り込み）に移行。総配信数は減るが、1通あたりの売上効率は大幅に上がる。`);
  }
  if (actionParas.length === 0) {
    actionParas.push(`現状は安定運用中。来月以降も配信数・開封率・転換率・売上/通 の昨対モニタリングを継続。`);
  }
  sections.push({
    eyebrow: "IV",
    heading: "ネクストアクション",
    paragraphs: actionParas,
  });

  return { tone, headline, sections };
}

export default async function RmailPage({ searchParams }: { searchParams: SearchParams }) {
  const { ym: ymParam } = await searchParams;
  const available = getYearMonthsWithYoY(STORE_ID);
  const targetYM = ymParam || available[0];
  if (!targetYM) return <div className="p-10">対象月がありません</div>;

  const [y, m] = targetYM.split("-").map(Number);
  const lastYearYM = `${y - 1}-${String(m).padStart(2, "0")}`;
  const compare = getRmailMonthlyCompare(STORE_ID, targetYM);

  // KpiCard 用スパークライン（月次推移）
  const series = compare.monthlySeries;
  const salesSpark = series.map((s) => ({ x: s.ym.slice(2), thisYear: s.sales }));
  const sentSpark = series.map((s) => ({ x: s.ym.slice(2), thisYear: s.sent }));
  const clicksSpark = series.map((s) => ({ x: s.ym.slice(2), thisYear: s.clicks }));

  // AI リポート（01 と 02 の間に表示）
  const report = buildRmailReport(compare.thisYear, compare.lastYear, compare.yoy, targetYM);

  return (
    <>
      <PageHeader
        eyebrow={`R-Mail · ${STORE_DISPLAY_NAME}`}
        title={`メルマガ分析 ${targetYM.replace("-", "年")}月`}
        periodLabel={`${targetYM} vs ${lastYearYM}`}
        comparisonLabel="比較：前年同月"
        right={
          <div className="flex gap-1.5">
            {available.map((ym) => (
              <Link
                key={ym}
                href={`/rmail?ym=${ym}`}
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
      <div className="px-8 py-8 space-y-10">
        {/* 01 — KPI（ダッシュボード最上部と同じトーン：大きな数値＋スパークライン＋YoYバッジ） */}
        <section>
          <SectionHeader eyebrow="01" title="今月のKPI（昨年同月との比較）" hint="主要5指標。各カードに月次推移ミニチャートを表示。" />
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
            <KpiCard
              label="メルマガ売上"
              labelEn="Sales"
              value={formatYen(compare.thisYear.sales)}
              unit="円"
              yoy={compare.yoy.sales}
              prevValue={formatYenFull(compare.lastYear.sales)}
              spark={salesSpark}
              sparkColor={compare.yoy.sales != null && compare.yoy.sales >= 0 ? "blue" : "red"}
              icon="sales"
            />
            <KpiCard
              label="配信数"
              labelEn="Sent"
              value={compare.thisYear.sent.toLocaleString("ja-JP")}
              unit="通"
              yoy={compare.yoy.sent}
              prevValue={`${compare.lastYear.sent.toLocaleString("ja-JP")} 通`}
              spark={sentSpark}
              sparkColor={compare.yoy.sent != null && compare.yoy.sent >= 0 ? "green" : "red"}
              icon="access"
            />
            <KpiCard
              label="開封率"
              labelEn="Open Rate"
              value={compare.thisYear.open_rate.toFixed(1)}
              unit="%"
              yoy={compare.yoy.open_rate}
              prevValue={`${compare.lastYear.open_rate.toFixed(1)} %`}
              icon="cvr"
            />
            <KpiCard
              label="送客数"
              labelEn="Clicks"
              value={compare.thisYear.clicks.toLocaleString("ja-JP")}
              unit="人"
              yoy={compare.yoy.clicks}
              prevValue={`${compare.lastYear.clicks.toLocaleString("ja-JP")} 人`}
              spark={clicksSpark}
              sparkColor={compare.yoy.clicks != null && compare.yoy.clicks >= 0 ? "green" : "red"}
              icon="access"
            />
            <KpiCard
              label="転換率"
              labelEn="CVR"
              value={compare.thisYear.conv_rate.toFixed(1)}
              unit="%"
              yoy={compare.yoy.conv_rate}
              prevValue={`${compare.lastYear.conv_rate.toFixed(1)} %`}
              icon="cvr"
            />
          </div>
        </section>

        {/* 02 — AI メルマガ分析リポート（01 と グラフの間） */}
        <section>
          <SectionHeader eyebrow="02" title="AI メルマガ分析リポート" hint="配信量・エンゲージメント・売上効率・ネクストアクションを自動診断。" />
          <AiCommentBox tone={report.tone} title="AI メルマガ分析リポート" headline={report.headline}>
            <AiReportSections sections={report.sections} />
          </AiCommentBox>
        </section>

        {/* 03 — グラフ比較 */}
        <section>
          <SectionHeader
            eyebrow="03"
            title="主要指標の昨対バー比較"
            hint={`${targetYM}（紺）と ${lastYearYM}（グレー）を主要5指標で並列比較。`}
          />
          <div className="bg-paper border border-[var(--rule)] rounded-lg p-5">
            <RmailCompareChart
              thisYear={compare.thisYear}
              lastYear={compare.lastYear}
              targetYM={targetYM}
              lastYM={lastYearYM}
            />
          </div>
        </section>

        {/* 04 — 指標の読み方ガイド（T-RM3） */}
        <section>
          <SectionHeader
            eyebrow="04"
            title="指標の読み方ガイド"
            hint="メルマガKPIの意味と目安を店長言葉で。数値が下がったときの打ち手も併記。"
          />
          <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="bg-[var(--surface)]/80 text-ink-muted">
                  <th className="py-3 pl-5 pr-3 text-left eyebrow font-bold w-[140px]">指標</th>
                  <th className="py-3 px-3 text-left eyebrow font-bold w-[220px]">一言で言うと</th>
                  <th className="py-3 px-3 text-left eyebrow font-bold w-[140px]">目安</th>
                  <th className="py-3 pl-3 pr-5 text-left eyebrow font-bold">下がったときの打ち手</th>
                </tr>
              </thead>
              <tbody>
                {[
                  { k: "配信数", w: "今月メルマガを何通送ったか（配信回数 × 1回あたり配信先）。", g: "減ると売上の上限が下がる。前年と同水準を維持が基本。", a: "リスト精査・配信頻度の見直し。離脱が多ければ配信回数を減らして1通の質を上げる。" },
                  { k: "開封率", w: "送ったメルマガのうち、件名を見てクリック（開封）された割合。", g: "**20%以上が良い**。15%以下は要対策。", a: "件名の見直し（具体性・絵文字・数字）、配信時間帯の変更、セグメント配信、件名 A/B テスト。" },
                  { k: "クリック数", w: "メルマガ本文内のリンクを実際にクリックした人数。", g: "開封者の **10〜20%** が目安。", a: "本文の構成見直し（ファーストビューにCTA）、画像メイン→テキストリンク併用、商品の見せ方を変える。" },
                  { k: "転換率 (CVR)", w: "クリックした人のうち、実際に購入に至った割合。", g: "**3〜5%が良い**。1%以下は要改善。", a: "LP（着地ページ）の改善、クーポン併用、限定性訴求（数量・期間）、レビュー量の増加。" },
                  { k: "売上", w: "メルマガ経由で発生した売上金額（合計）。", g: "前年同月と比較。**+5% 以上で好調、▲10% で要対策**。", a: "配信数 × 開封率 × CVR × 客単価 のどこが落ちたかを 03 グラフで特定。" },
                  { k: "売上/通", w: "1通あたりの売上効率。配信数の規模感を抜きにメルマガの「質」が見える。", g: "**30円以上**で良い水準。10円未満は配信品質を疑う。", a: "セグメント配信で精度を上げる（一斉配信より購買履歴ベース）、件名・本文・LP の総合改善。" },
                ].map((row) => (
                  <tr key={row.k} className="border-t border-[var(--rule)] hover:bg-[var(--paper-warm)]/50">
                    <td className="py-3 pl-5 pr-3 text-ink font-bold align-top">{row.k}</td>
                    <td className="py-3 px-3 text-ink-soft text-[13px] leading-relaxed align-top">{row.w}</td>
                    <td className="py-3 px-3 text-[12px] text-ink-soft leading-relaxed align-top">
                      <span dangerouslySetInnerHTML={{ __html: row.g.replace(/\*\*([^*]+)\*\*/g, '<strong class="text-[var(--orange-dark)] font-bold">$1</strong>') }} />
                    </td>
                    <td className="py-3 pl-3 pr-5 text-[12px] text-ink-muted leading-relaxed align-top">{row.a}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 05 — 詳細表 */}
        <section>
          <SectionHeader eyebrow="05" title="詳細データ表（今期 vs 昨年同月）" hint="メルマガ関連の全指標を昨対で一覧。" />
          <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
            <table className="w-full text-[15px]">
              <thead>
                <tr className="bg-[var(--surface)] text-ink-soft border-b-2 border-[var(--rule-strong)]">
                  <th className="py-2.5 pl-5 pr-3 text-left text-[12.5px] font-bold tracking-wide">指標</th>
                  <th className="py-2.5 px-3 text-right text-[12.5px] font-bold tracking-wide w-[170px]">{targetYM}（今期）</th>
                  <th className="py-2.5 px-3 text-right text-[12.5px] font-bold tracking-wide w-[170px]">{lastYearYM}（昨年）</th>
                  <th className="py-2.5 pl-3 pr-5 text-right text-[12.5px] font-bold tracking-wide w-[110px]">昨対</th>
                </tr>
              </thead>
              <tbody className="[&>tr:nth-child(even)]:bg-[var(--surface)]/30">
                <Row label="配信回数" ty={`${compare.thisYear.send_count} 回`} ly={`${compare.lastYear.send_count} 回`} yoy={compare.yoy.send_count} />
                <Row label="送信数" ty={`${compare.thisYear.sent.toLocaleString("ja-JP")} 通`} ly={`${compare.lastYear.sent.toLocaleString("ja-JP")} 通`} yoy={compare.yoy.sent} />
                <Row label="開封数" ty={`${compare.thisYear.opened.toLocaleString("ja-JP")} 件`} ly={`${compare.lastYear.opened.toLocaleString("ja-JP")} 件`} yoy={compare.yoy.opened} />
                <Row label="開封率" ty={`${compare.thisYear.open_rate.toFixed(1)} %`} ly={`${compare.lastYear.open_rate.toFixed(1)} %`} yoy={compare.yoy.open_rate} />
                <Row label="送客数（クリック）" ty={`${compare.thisYear.clicks.toLocaleString("ja-JP")} 人`} ly={`${compare.lastYear.clicks.toLocaleString("ja-JP")} 人`} yoy={compare.yoy.clicks} />
                <Row label="転換数" ty={`${compare.thisYear.orders.toLocaleString("ja-JP")} 件`} ly={`${compare.lastYear.orders.toLocaleString("ja-JP")} 件`} yoy={compare.yoy.orders} />
                <Row label="転換率 (CVR)" ty={`${compare.thisYear.conv_rate.toFixed(1)} %`} ly={`${compare.lastYear.conv_rate.toFixed(1)} %`} yoy={compare.yoy.conv_rate} />
                <Row label="売上" ty={formatYenFull(compare.thisYear.sales)} ly={formatYenFull(compare.lastYear.sales)} yoy={compare.yoy.sales} bold />
                <Row label="売上/通" ty={`${compare.thisYear.sales_per_send.toFixed(1)} 円`} ly={`${compare.lastYear.sales_per_send.toFixed(1)} 円`} yoy={compare.yoy.sales_per_send} />
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}

function Row({ label, ty, ly, yoy, bold }: { label: string; ty: string; ly: string; yoy: number | null; bold?: boolean }) {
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
