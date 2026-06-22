import type { ProductCpcRow, KeywordCpcRow } from "@/lib/analysis/cpcSettings";
import { cn, formatYen, sanitizeProductName } from "@/lib/utils";

function RoasCell({ roas }: { roas: number | null }) {
  if (roas == null) return <span className="text-ink-faint text-[12px]">—</span>;
  const cls = roas >= 300 ? "text-[var(--green-deep)]" : roas >= 100 ? "text-ink" : "text-[var(--red-deep)]";
  return <span className={cn("num text-[13px] font-bold", cls)}>{roas.toFixed(0)}%</span>;
}

export function ProductCpcTable({ rows }: { rows: ProductCpcRow[] }) {
  return (
    <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="bg-[var(--surface)]/80 text-ink-muted">
            <th className="py-3 pl-5 pr-3 text-left eyebrow font-bold">商品</th>
            <th className="py-3 px-3 text-right eyebrow font-bold w-[100px]">上限CPC</th>
            <th className="py-3 px-3 text-right eyebrow font-bold w-[100px]">クリック</th>
            <th className="py-3 px-3 text-right eyebrow font-bold w-[120px]">広告費</th>
            <th className="py-3 px-3 text-right eyebrow font-bold w-[120px]">広告売上</th>
            <th className="py-3 pl-3 pr-5 text-right eyebrow font-bold w-[80px]">ROAS</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.product_code} className="border-t border-[var(--rule)]">
              <td className="py-3 pl-5 pr-3">
                <div className="line-clamp-1 max-w-[400px] text-ink font-medium">{sanitizeProductName(r.name) || r.product_code}</div>
                <div className="num text-[11px] text-ink-muted">{r.product_code}</div>
              </td>
              <td className="py-3 px-3 text-right">
                <span className="num text-[14px] font-bold text-ink">{r.max_cpc ?? "—"}</span>
                <span className="text-[10px] text-ink-muted ml-0.5">円</span>
              </td>
              <td className="py-3 px-3 text-right num text-[12px] text-ink-soft">{r.clicks?.toLocaleString("ja-JP") ?? "—"}</td>
              <td className="py-3 px-3 text-right num text-[12px] text-ink-soft">{r.cost != null ? formatYen(r.cost) + "円" : "—"}</td>
              <td className="py-3 px-3 text-right num text-[13px] text-ink font-medium">{r.sales != null ? formatYen(r.sales) + "円" : "—"}</td>
              <td className="py-3 pl-3 pr-5 text-right"><RoasCell roas={r.roas} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="px-5 py-2 text-[11px] text-ink-muted border-t border-[var(--rule)] bg-[var(--surface)]/30">
        ※ 上限CPCは <span className="num">{rows[0]?.snapshot_date}</span> 時点のスナップショット。ROASは直近月の実績。
      </div>
    </div>
  );
}

export function KeywordCpcTable({ rows }: { rows: KeywordCpcRow[] }) {
  return (
    <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="bg-[var(--surface)]/80 text-ink-muted">
            <th className="py-3 pl-5 pr-3 text-left eyebrow font-bold">キーワード</th>
            <th className="py-3 px-3 text-right eyebrow font-bold w-[120px]">入札単価</th>
            <th className="py-3 px-3 text-right eyebrow font-bold w-[100px]">クリック</th>
            <th className="py-3 px-3 text-right eyebrow font-bold w-[120px]">広告費</th>
            <th className="py-3 px-3 text-right eyebrow font-bold w-[120px]">広告売上</th>
            <th className="py-3 pl-3 pr-5 text-right eyebrow font-bold w-[80px]">ROAS</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.keyword} className="border-t border-[var(--rule)]">
              <td className="py-3 pl-5 pr-3 text-ink font-medium">{r.keyword}</td>
              <td className="py-3 px-3 text-right">
                <span className="num text-[14px] font-bold text-ink">{r.bid_price ?? "—"}</span>
                <span className="text-[10px] text-ink-muted ml-0.5">円</span>
              </td>
              <td className="py-3 px-3 text-right num text-[12px] text-ink-soft">{r.clicks?.toLocaleString("ja-JP") ?? "—"}</td>
              <td className="py-3 px-3 text-right num text-[12px] text-ink-soft">{r.cost != null ? formatYen(r.cost) + "円" : "—"}</td>
              <td className="py-3 px-3 text-right num text-[13px] text-ink font-medium">{r.sales != null ? formatYen(r.sales) + "円" : "—"}</td>
              <td className="py-3 pl-3 pr-5 text-right"><RoasCell roas={r.roas} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="px-5 py-2 text-[11px] text-ink-muted border-t border-[var(--rule)] bg-[var(--surface)]/30">
        ※ 入札単価は <span className="num">{rows[0]?.snapshot_date}</span> 時点のスナップショット。ROASは直近月の実績。
      </div>
    </div>
  );
}
