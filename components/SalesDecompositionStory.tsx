/**
 * 売上変化の要因分解を「素人が読める物語」として表示する。
 * 構造：
 *  1) 結論バナー（売上総差分 + 主因の一言）
 *  2) 3要素ストーリーカード（アクセス / CVR / 客単価、それぞれ「実数 → 効果額 → 説明」を縦に並べる）
 *
 * 既存 Waterfall は「数値が分かる人向け」だが、店長は「何が悪くて何が良かったか」を1秒で知りたい。
 * このコンポーネントは Recharts を使わず、HTML/CSS だけで明示的に「主因」を太字＋背景色で示す。
 */
import { cn, formatJPY } from "@/lib/utils";

type Props = {
  lastYearSales: number;
  thisYearSales: number;
  accessEffect: number;
  cvrEffect: number;
  priceEffect: number;
  // 実数（解説の根拠として表示）
  thisAccess: number;
  lastAccess: number;
  thisCvr: number;          // 既に小数（0.0287 = 2.87%）
  lastCvr: number;
  thisAvgPrice: number;
  lastAvgPrice: number;
  // YoY 率（小数。null は計算不可）
  accessYoy: number | null;
  cvrYoy: number | null;
  priceYoy: number | null;
};

type Factor = {
  key: "access" | "cvr" | "price";
  label: string;          // "アクセス"
  laymanLabel: string;    // "お店に来た人の数"
  unit: string;           // "人" / "%" / "円"
  thisVal: number;
  lastVal: number;
  yoy: number | null;
  effect: number;         // 売上寄与額
  formatVal: (v: number) => string;
};

function signedYen(amount: number): string {
  if (amount === 0) return "±0円";
  const sign = amount > 0 ? "+" : "▲";
  // formatJPY は既に「円 / 万円 / 億円」を付けて返すので、ここで追加しない
  return `${sign}${formatJPY(Math.abs(amount))}`;
}

function signedPct(yoy: number | null): string {
  if (yoy == null) return "—";
  const sign = yoy >= 0 ? "+" : "▲";
  return `${sign}${(Math.abs(yoy) * 100).toFixed(1)}%`;
}

export function SalesDecompositionStory({
  lastYearSales, thisYearSales,
  accessEffect, cvrEffect, priceEffect,
  thisAccess, lastAccess, thisCvr, lastCvr, thisAvgPrice, lastAvgPrice,
  accessYoy, cvrYoy, priceYoy,
}: Props) {
  const totalDelta = thisYearSales - lastYearSales;
  const totalYoy = lastYearSales > 0 ? totalDelta / lastYearSales : null;

  const factors: Factor[] = [
    {
      key: "access", label: "アクセス", laymanLabel: "お店に来た人の数", unit: "人",
      thisVal: thisAccess, lastVal: lastAccess, yoy: accessYoy, effect: accessEffect,
      formatVal: (v) => v.toLocaleString("ja-JP"),
    },
    {
      key: "cvr", label: "CVR（転換率）", laymanLabel: "来た人のうち買う人の割合", unit: "%",
      thisVal: thisCvr * 100, lastVal: lastCvr * 100, yoy: cvrYoy, effect: cvrEffect,
      formatVal: (v) => `${v.toFixed(2)}%`,
    },
    {
      key: "price", label: "客単価", laymanLabel: "1回の購入金額", unit: "円",
      thisVal: thisAvgPrice, lastVal: lastAvgPrice, yoy: priceYoy, effect: priceEffect,
      formatVal: (v) => formatJPY(v),
    },
  ];

  // 最大寄与（絶対値）
  const sortedByAbs = [...factors].sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect));
  const topDriver = sortedByAbs[0];
  const pushUp = factors.filter((f) => f.effect > 0).sort((a, b) => b.effect - a.effect)[0];
  const pushDown = factors.filter((f) => f.effect < 0).sort((a, b) => a.effect - b.effect)[0];

  // 結論バナーの tone
  const tone: "good" | "warning" | "alert" | "info" =
    totalYoy == null ? "info"
    : totalYoy >= 0.05 ? "good"
    : totalYoy <= -0.05 ? "alert"
    : Math.abs(totalDelta) > 0 ? "warning" : "info";

  const toneStyle: Record<typeof tone, { bg: string; border: string; text: string; badge: string; badgeText: string }> = {
    good:    { bg: "bg-[var(--green-soft)]/60", border: "border-[var(--green)]/40", text: "text-[var(--green-deep)]", badge: "bg-[var(--green)] text-white", badgeText: "増収" },
    warning: { bg: "bg-[var(--amber-soft)]/60", border: "border-[var(--amber)]/40", text: "text-[var(--amber-deep)]", badge: "bg-[var(--amber)] text-white", badgeText: "ほぼ横ばい" },
    alert:   { bg: "bg-[var(--red-soft)]/60", border: "border-[var(--red)]/40", text: "text-[var(--red-deep)]", badge: "bg-[var(--red)] text-white", badgeText: "減収" },
    info:    { bg: "bg-[var(--blue-soft)]/60", border: "border-[var(--blue)]/40", text: "text-[var(--blue-deep)]", badge: "bg-[var(--blue)] text-white", badgeText: "情報" },
  };
  const ts = toneStyle[tone];

  // 物語文（結論）
  const conclusionText = (() => {
    if (totalYoy == null) return `売上は ${formatJPY(thisYearSales)}。昨対比較は計算不可。`;
    if (pushUp && pushDown && Math.abs(pushDown.effect) > Math.abs(pushUp.effect) * 0.7 && Math.abs(pushUp.effect) > Math.abs(pushDown.effect) * 0.7) {
      // 押し上げと押し下げが拮抗 → 相殺ストーリー
      return `売上は **${signedYen(totalDelta)}**。**${pushUp.label}が ${signedYen(pushUp.effect)} 押し上げ**、一方で **${pushDown.label}が ${signedYen(pushDown.effect)} 押し下げ** て、ほぼ相殺。`;
    }
    if (totalDelta >= 0 && pushUp) {
      return `売上は **${signedYen(totalDelta)}**。**${pushUp.label}の改善** が最大の押し上げ要因（${signedYen(pushUp.effect)}）。`;
    }
    if (totalDelta < 0 && pushDown) {
      return `売上は **${signedYen(totalDelta)}**。**${pushDown.label}の低下** が最大の押し下げ要因（${signedYen(pushDown.effect)}）。`;
    }
    return `売上は ${signedYen(totalDelta)}（${signedPct(totalYoy)}）。`;
  })();

  return (
    <div className="space-y-4">
      {/* 結論バナー */}
      <div className={cn("border rounded-lg p-5 flex items-start gap-4", ts.bg, ts.border)}>
        <div className="shrink-0 flex flex-col items-center justify-center min-w-[120px] pr-4 border-r border-[var(--rule)]">
          <div className={cn("text-[10px] font-bold tracking-wider px-2 py-0.5 rounded mb-2", ts.badge)}>{ts.badgeText}</div>
          <div className={cn("num text-[26px] font-bold leading-none", ts.text)}>
            {signedYen(totalDelta)}
          </div>
          <div className="text-[11px] text-ink-muted mt-1.5 num">
            昨対 {signedPct(totalYoy)}
          </div>
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[10px] eyebrow text-ink-muted mb-1">今期売上の昨対変化</div>
          <p
            className="text-[14px] text-ink leading-relaxed"
            dangerouslySetInnerHTML={{ __html: conclusionText.replace(/\*\*([^*]+)\*\*/g, '<strong class="text-ink font-bold">$1</strong>') }}
          />
          <div className="mt-2 text-[11px] text-ink-muted">
            昨年 {formatJPY(lastYearSales)} → 今期 {formatJPY(thisYearSales)}
          </div>
        </div>
      </div>

      {/* 3要素ストーリーカード */}
      <div className="grid md:grid-cols-3 gap-3">
        {factors.map((f) => {
          const isTopDriver = topDriver.key === f.key;
          const effectPos = f.effect > 0;
          const effectMag = Math.abs(f.effect);
          const effectColor = effectMag < 10_000 ? "text-ink-muted" : effectPos ? "text-[var(--green-deep)]" : "text-[var(--red-deep)]";
          const effectBg = effectMag < 10_000 ? "bg-[var(--surface)]/60" : effectPos ? "bg-[var(--green-soft)]/40" : "bg-[var(--red-soft)]/40";
          const direction = effectPos ? "押し上げ" : "押し下げ";
          const yoyArrow = f.yoy == null ? "" : f.yoy >= 0 ? "▲" : "▼";
          const yoyColor = f.yoy == null ? "text-ink-faint" : f.yoy >= 0 ? "text-[var(--green-deep)]" : "text-[var(--red-deep)]";

          // 平易な説明文
          const explainText = (() => {
            if (f.yoy == null) return `${f.laymanLabel}の昨対は計算不可。`;
            const yoyAbsPct = (Math.abs(f.yoy) * 100).toFixed(1);
            const yoyDir = f.yoy >= 0 ? "増えた" : "減った";
            const effectDir = effectPos ? "増えた" : "減った";
            const effectAbs = formatJPY(effectMag);
            return `**${f.laymanLabel}** が ${yoyAbsPct}% ${yoyDir} ことで、売上が ${effectAbs} ${effectDir}。`;
          })();

          return (
            <div
              key={f.key}
              className={cn(
                "rounded-lg border p-4 flex flex-col",
                effectBg,
                isTopDriver ? "border-ink/30 ring-1 ring-ink/15" : "border-[var(--rule)]",
              )}
            >
              {/* ヘッダ：ラベル + 主因バッジ */}
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="min-w-0">
                  <div className="text-[13px] font-bold text-ink">{f.label}</div>
                  <div className="text-[11px] text-ink-muted mt-0.5">{f.laymanLabel}</div>
                </div>
                {isTopDriver && (
                  <span className="shrink-0 text-[9px] font-bold tracking-wider px-1.5 py-0.5 rounded bg-ink text-paper">
                    {effectPos ? "最大の押し上げ" : "最大の押し下げ"}
                  </span>
                )}
              </div>

              {/* 寄与額（大きく） */}
              <div className={cn("num text-[22px] font-bold leading-none mt-2", effectColor)}>
                {signedYen(f.effect)}
              </div>
              <div className="text-[10.5px] text-ink-muted mt-1">売上への{direction}効果</div>

              {/* 実数比較 */}
              <div className="mt-3 pt-3 border-t border-[var(--rule)] grid grid-cols-2 gap-2">
                <div>
                  <div className="text-[10px] eyebrow text-ink-faint">昨年</div>
                  <div className="num text-[12px] text-ink-muted">{f.formatVal(f.lastVal)}</div>
                </div>
                <div>
                  <div className="text-[10px] eyebrow text-ink-muted">今期</div>
                  <div className="num text-[12px] font-bold text-ink">{f.formatVal(f.thisVal)}</div>
                </div>
              </div>

              {/* 昨対 % */}
              <div className={cn("mt-2 num text-[11px] font-bold", yoyColor)}>
                {yoyArrow} {signedPct(f.yoy).replace(/^[+▲]/, "")}（昨対）
              </div>

              {/* 物語文 */}
              <p
                className="mt-3 text-[11.5px] text-ink-soft leading-relaxed"
                dangerouslySetInnerHTML={{ __html: explainText.replace(/\*\*([^*]+)\*\*/g, '<strong class="text-ink font-bold">$1</strong>') }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
