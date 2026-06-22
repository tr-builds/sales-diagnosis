import Link from "next/link";
import type { ChannelBreakdown } from "@/lib/analysis/channels";
import { cn, formatYen, formatYenFull } from "@/lib/utils";

type ChannelDef = { key: keyof ChannelBreakdown; label: string; color: string; bg: string; bar: string; detailHref?: (code: string) => string };
const CHANNELS: ChannelDef[] = [
  { key: "overall",   label: "全体",            color: "text-ink",                bg: "bg-[var(--surface)]",     bar: "bg-[var(--navy)]" },
  { key: "ad",        label: "広告（RPP）",      color: "text-blue",               bg: "bg-[var(--blue-soft)]",   bar: "bg-[var(--blue)]",
    detailHref: (code) => `/ads?productCode=${encodeURIComponent(code)}` },
  { key: "affiliate", label: "アフィリ",         color: "text-[var(--purple)]",     bg: "bg-[var(--purple-soft)]", bar: "bg-[var(--purple)]",
    detailHref: (code) => `/affiliate?productCode=${encodeURIComponent(code)}` },
  { key: "seo",       label: "SEO・その他",      color: "text-[var(--green-deep)]", bg: "bg-[var(--green-soft)]",  bar: "bg-[var(--green)]",
    detailHref: (code) => `/seo?productCode=${encodeURIComponent(code)}` },
];

const METRICS = [
  { key: "sales",     label: "売上",     format: (v: number) => formatYen(v), unit: "円" },
  { key: "access",    label: "アクセス", format: (v: number) => v.toLocaleString("ja-JP"), unit: "人" },
  { key: "cvr",       label: "CVR",      format: (v: number) => (v === 0 ? "—" : `${(v * 100).toFixed(2)}%`), unit: "" },
  { key: "avg_price", label: "客単価",   format: (v: number) => (v === 0 ? "—" : formatYen(v)), unit: "円" },
] as const;

function yoyChip(ty: number, ly: number) {
  if (ly === 0) return { text: ty === 0 ? "—" : "新規", color: "text-ink-faint", cls: "" };
  const r = (ty - ly) / ly;
  const sign = r >= 0 ? "▲" : "▼";
  const abs = Math.abs(r);
  if (abs < 0.03) return { text: `${sign}${(abs * 100).toFixed(1)}%`, color: "text-ink-soft", cls: "" };
  if (r >= 0) {
    const cls = abs >= 0.30 ? "bg-[var(--green)] text-white" : abs >= 0.10 ? "bg-[var(--green-soft)] text-[var(--green-deep)]" : "bg-[var(--green-soft)]/60 text-[var(--green-deep)]";
    return { text: `${sign}${(abs * 100).toFixed(1)}%`, color: "", cls };
  }
  const cls = abs >= 0.30 ? "bg-[var(--red)] text-white" : abs >= 0.10 ? "bg-[var(--red-soft)] text-[var(--red-deep)]" : "bg-[var(--red-soft)]/60 text-[var(--red-deep)]";
  return { text: `${sign}${(abs * 100).toFixed(1)}%`, color: "", cls };
}

/**
 * 最大悪化チャネル（売上昨対が最も悪い）を返す
 */
function findWorstChannel(data: ChannelBreakdown): { key: keyof ChannelBreakdown; yoy: number } | null {
  const candidates: Array<{ key: keyof ChannelBreakdown; yoy: number }> = [];
  for (const c of CHANNELS) {
    if (c.key === "overall") continue;
    const ly = data[c.key].lastYear.sales;
    const ty = data[c.key].thisYear.sales;
    if (ly > 0) {
      candidates.push({ key: c.key, yoy: (ty - ly) / ly });
    }
  }
  candidates.sort((a, b) => a.yoy - b.yoy);
  return candidates[0] && candidates[0].yoy < -0.05 ? candidates[0] : null;
}

function buildInsight(data: ChannelBreakdown, worst: ReturnType<typeof findWorstChannel>): string {
  if (!worst) {
    return "全チャネル安定。明確な悪化要因は見られません。引き続き各チャネルの動向を観察してください。";
  }
  const labelMap: Record<string, string> = {
    ad: "広告（RPP）",
    affiliate: "アフィリエイト",
    seo: "SEO・その他",
  };
  const channelLabel = labelMap[worst.key as string];
  const yoyText = `${worst.yoy >= 0 ? "▲" : "▼"}${Math.abs(worst.yoy * 100).toFixed(1)}%`;

  // チャネル内のアクセスとCVR比較
  const ch = data[worst.key];
  const accessYoY = ch.lastYear.access > 0 ? (ch.thisYear.access - ch.lastYear.access) / ch.lastYear.access : null;
  const cvrYoY = ch.lastYear.cvr > 0 ? (ch.thisYear.cvr - ch.lastYear.cvr) / ch.lastYear.cvr : null;

  let cause = "";
  if (accessYoY != null && cvrYoY != null) {
    if (Math.abs(accessYoY) > Math.abs(cvrYoY) && accessYoY < 0) {
      cause = `アクセスが ${(accessYoY * 100).toFixed(1)}% と大きく低下しており、これが主因。`;
    } else if (cvrYoY < 0) {
      cause = `CVRが ${(cvrYoY * 100).toFixed(1)}% と低下しており、これが主因。`;
    } else {
      cause = `売上が落ちている一方、アクセスやCVRには大きな悪化が見られないため、客単価低下が要因の可能性。`;
    }
  } else if (worst.key === "affiliate") {
    cause = "アフィリエイトはアクセス取得不可ですが、売上ベースで悪化。インフルエンサー紹介の終了や ROOM 露出変化の可能性。";
  } else if (accessYoY != null && accessYoY < 0) {
    cause = `アクセスが ${(accessYoY * 100).toFixed(1)}% と低下しています。`;
  }

  const action =
    worst.key === "ad"
      ? "RPP の上限CPC、AI/KW 設定を確認してください。"
      : worst.key === "seo"
        ? "楽天検索順位と商品ページのSEO要因を確認してください。"
        : "アフィリエイト経由の商品別売上で原因商品を特定してください。";

  return `${channelLabel} が昨対 ${yoyText} と最も悪化。${cause} ${action}`;
}

export function ChannelBreakdownPanel({ data, productCode }: { data: ChannelBreakdown; productCode?: string }) {
  const worst = findWorstChannel(data);
  const insight = buildInsight(data, worst);

  return (
    <div className="space-y-4">
      {/* AI 解説 */}
      <div className="bg-paper border border-[var(--rule)] rounded-lg p-4 flex items-start gap-3">
        <span className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold tracking-wider bg-[var(--orange-soft)] text-[var(--orange-dark)] shrink-0">
          AI 解説
        </span>
        <p className="text-[14px] text-ink leading-relaxed">{insight}</p>
      </div>

      {/* テーブル */}
      <div className="border border-[var(--rule)] rounded-lg overflow-hidden bg-paper">
        <table className="w-full text-[14px]">
          <thead>
            <tr className="bg-[var(--surface)]/80 text-ink-muted">
              <th className="py-3 pl-5 pr-3 text-left eyebrow font-bold">指標</th>
              {CHANNELS.map((c) => {
                const isWorst = worst?.key === c.key;
                return (
                  <th key={c.key} className="py-3 px-3 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <span className={cn("inline-block w-2.5 h-2.5 rounded-sm", c.bar)} />
                      <span className={cn("font-bold text-[13px]", c.color)}>{c.label}</span>
                      {isWorst && (
                        <span className="inline-block px-1.5 py-0.5 rounded text-[9px] font-bold bg-[var(--red)] text-white">要対応</span>
                      )}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {METRICS.map((m) => (
              <tr key={m.key} className="border-t border-[var(--rule)]">
                <td className="py-3 pl-5 pr-3 text-ink font-bold text-[14px]">{m.label}</td>
                {CHANNELS.map((c) => {
                  const ty = data[c.key].thisYear[m.key as keyof typeof data.overall.thisYear];
                  const ly = data[c.key].lastYear[m.key as keyof typeof data.overall.thisYear];
                  const valueText = m.format(ty);
                  const isAffAccess = c.key === "affiliate" && m.key === "access";
                  const chip = yoyChip(ty, ly);
                  const isWorst = worst?.key === c.key;
                  return (
                    <td key={c.key} className={cn("py-3.5 px-3 text-right", isWorst && "bg-[var(--red-soft)]/30")}>
                      {isAffAccess ? (
                        <span className="text-ink-muted text-[12px]">取得不可</span>
                      ) : (
                        <>
                          <div className="num text-[16px] font-bold text-ink leading-tight">
                            {valueText}{m.unit && <span className="text-[10px] text-ink-muted ml-0.5">{m.unit}</span>}
                          </div>
                          <div className="mt-1 flex items-center justify-end gap-1.5">
                            <span className={cn("num text-[12px] font-bold px-1.5 py-0.5 rounded", chip.cls, chip.color)}>
                              {chip.text}
                            </span>
                            {ly > 0 && (
                              <span className="num text-[11px] text-ink-muted">
                                (昨年 {m.format(ly)})
                              </span>
                            )}
                          </div>
                        </>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {productCode && (
          <div className="border-t border-[var(--rule)] px-5 py-3 bg-[var(--paper-warm)] flex flex-wrap gap-2 justify-end">
            {CHANNELS.filter((c) => c.detailHref).map((c) => (
              <Link
                key={c.key}
                href={c.detailHref!(productCode)}
                className={cn("inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-[12px] font-bold border", c.bg, c.color, "hover:opacity-80")}
              >
                {c.label}の詳細 →
              </Link>
            ))}
          </div>
        )}
        <div className="px-5 py-2.5 border-t border-[var(--rule)] bg-[var(--surface)]/40 text-[12px] text-ink-muted leading-snug">
          ※ SEO・その他は <span className="num font-bold">全体 − 広告 − アフィリ</span> の残差（カテゴリ・特集経由を含む）。アフィリのアクセスは楽天側で取得不可。
        </div>
      </div>
    </div>
  );
}
