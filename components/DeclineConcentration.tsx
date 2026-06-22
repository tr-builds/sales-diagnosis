"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { CHART } from "./charts/chartColors";
import { cn, formatYenFull, formatPct, sanitizeProductName } from "@/lib/utils";
import type { ContributionAnalysis } from "@/lib/analysis/overall";

type Props = {
  contribution: ContributionAnalysis;
  totalDelta: number;
};

const COLORS = [CHART.red, CHART.orange, CHART.orangeLight, CHART.orangeSoft, CHART.inkFaint, CHART.ruleStrong];

export function DeclineConcentration({ contribution, totalDelta }: Props) {
  const top5 = contribution.decliningProducts.slice(0, 5);
  const rest = contribution.decliningProducts.slice(5);
  const restSum = rest.reduce((s, p) => s + p.delta, 0);

  const pieData = [
    ...top5.map((p, i) => ({
      name: sanitizeProductName(p.name).slice(0, 16) || p.product_code,
      value: Math.abs(p.delta),
      color: COLORS[i] || COLORS[5],
    })),
    ...(rest.length > 0
      ? [{ name: `その他 ${rest.length} 商品`, value: Math.abs(restSum), color: COLORS[5] }]
      : []),
  ];

  const totalDeclineAbs = Math.abs(contribution.totalDeclineDelta);
  const judgmentLabel =
    contribution.judgment === "individual"
      ? "特定の商品に集中"
      : contribution.judgment === "trend"
        ? "店舗全体に分散"
        : "個別 + 全体の複合";
  const judgmentTone =
    contribution.judgment === "individual"
      ? "text-[var(--red-deep)]"
      : contribution.judgment === "trend"
        ? "text-[var(--amber-deep)]"
        : "text-[var(--orange-dark)]";

  return (
    <div className="bg-paper border border-[var(--rule)] rounded-lg p-5 h-full flex flex-col">
      <div className="eyebrow">下落の広がり方</div>
      <div className={cn("mt-1 text-[18px] font-bold leading-tight", judgmentTone)}>
        {judgmentLabel}
      </div>
      <p className="mt-1 text-[12px] text-ink-muted">
        {contribution.judgment === "individual"
          ? "上位商品に下落が集中 → 個別ドリルダウンが効率的"
          : contribution.judgment === "trend"
            ? "下落寄与が分散 → 全体トレンドを確認"
            : "両方の対応が必要 → まず個別、並行して全体"}
      </p>

      {pieData.length > 0 ? (
        <div className="mt-3 flex items-start gap-3 min-w-0">
          {/* Pie */}
          <div className="relative w-[120px] h-[120px] shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey="value"
                  innerRadius={40}
                  outerRadius={58}
                  paddingAngle={2}
                  isAnimationActive={false}
                >
                  {pieData.map((d, i) => (
                    <Cell key={i} fill={d.color} stroke={CHART.paper} strokeWidth={1.5} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v: number) => formatYenFull(v)}
                  contentStyle={{ backgroundColor: CHART.paper, border: `1px solid ${CHART.rule}`, borderRadius: 6, fontSize: 11, padding: "6px 8px" }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <div className="text-[9px] text-ink-muted leading-none">下落合計</div>
              <div className="num text-[12px] font-bold text-[var(--red-deep)] mt-0.5 leading-none whitespace-nowrap">
                ▲{formatYenFull(totalDeclineAbs)}
              </div>
            </div>
          </div>
          {/* List */}
          <ul className="flex-1 min-w-0 space-y-1 text-[12px]">
            {pieData.map((d) => (
              <li key={d.name} className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: d.color }} />
                <span className="flex-1 truncate text-ink-soft">{d.name}</span>
                <span className="num text-ink font-semibold tabular-nums shrink-0 whitespace-nowrap">
                  ▲{formatYenFull(d.value)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="mt-3 text-[12px] text-ink-muted">下落商品はありません。</p>
      )}

      <div className="mt-auto pt-3 border-t border-[var(--rule)] grid grid-cols-3 gap-1.5 text-[11px]">
        <Stat label="TOP10寄与" value={formatPct(contribution.topNContribution, 0)} />
        <Stat label="マイナス商品" value={formatPct(contribution.declineRatio, 0)} />
        <Stat label="下落商品" value={`${contribution.decliningProducts.length}件`} />
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="text-center bg-[var(--paper-warm)] rounded-md px-1 py-1.5 border border-[var(--rule)]">
      <div className="text-ink-muted whitespace-nowrap text-[10px]">{label}</div>
      <div className="num text-[13px] font-bold text-ink mt-0.5">{value}</div>
    </div>
  );
}
