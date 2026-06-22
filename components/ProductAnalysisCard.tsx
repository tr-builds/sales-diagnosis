import type { ProductAnalysis } from "@/lib/analysis/productSummary";
import { cn } from "@/lib/utils";

function renderBold(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) =>
    p.startsWith("**") && p.endsWith("**") ? (
      <strong key={i} className="text-ink font-bold">
        {p.slice(2, -2)}
      </strong>
    ) : (
      <span key={i}>{p}</span>
    ),
  );
}

function statusIcon(status: ProductAnalysis["status"]) {
  if (status === "alert") {
    return (
      <div className="shrink-0 w-12 h-12 rounded-full bg-[var(--red-soft)] flex items-center justify-center">
        <svg className="w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--red)" }}>
          <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
          <line x1="12" y1="9" x2="12" y2="13" />
          <line x1="12" y1="17" x2="12.01" y2="17" />
        </svg>
      </div>
    );
  }
  if (status === "warning") {
    return (
      <div className="shrink-0 w-12 h-12 rounded-full bg-[var(--amber-soft)] flex items-center justify-center">
        <svg className="w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--amber)" }}>
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
      </div>
    );
  }
  return (
    <div className="shrink-0 w-12 h-12 rounded-full bg-[var(--green-soft)] flex items-center justify-center">
      <svg className="w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--green)" }}>
        <path d="M9 12l2 2 4-4" />
        <circle cx="12" cy="12" r="10" />
      </svg>
    </div>
  );
}

function statusBg(status: ProductAnalysis["status"]) {
  return {
    alert: "bg-[var(--red-soft)]/40 border-[var(--red)]/30",
    warning: "bg-[var(--amber-soft)]/40 border-[var(--amber)]/30",
    good: "bg-[var(--green-soft)]/40 border-[var(--green)]/30",
  }[status];
}

export function ProductAnalysisCard({ analysis }: { analysis: ProductAnalysis }) {
  return (
    <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
      <div className="flex items-center gap-2 px-5 py-2.5 bg-[var(--blue-soft)] border-b border-[var(--rule)]">
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-bold tracking-wider bg-[var(--blue)] text-white">
          AI 分析
        </span>
        <span className="text-[11px] text-[var(--blue-deep)] font-semibold">商品単位の自動分析</span>
      </div>
      <div className="px-6 py-5">
        <div className={cn("flex items-start gap-4 p-4 border rounded-lg", statusBg(analysis.status))}>
          {statusIcon(analysis.status)}
          <div className="min-w-0">
            <p className="text-[16px] font-bold text-ink leading-relaxed">{renderBold(analysis.headline)}</p>
            <p className="mt-2 text-[13px] text-ink-soft leading-relaxed">{renderBold(analysis.detail)}</p>
          </div>
        </div>

        {analysis.drivers.length > 0 && (
          <div className="mt-5">
            <div className="eyebrow mb-2.5">主要因の所見</div>
            <ul className="space-y-3">
              {analysis.drivers.map((d, i) => (
                <li key={i} className="flex gap-3">
                  <span
                    className={cn(
                      "shrink-0 mt-1 w-1.5 h-1.5 rounded-full",
                      d.kind === "decline" ? "bg-[var(--red)]" : "bg-[var(--green)]",
                    )}
                  />
                  <div>
                    <div className="text-[13px] font-bold text-ink">{d.label}</div>
                    <p className="mt-0.5 text-[12px] text-ink-soft leading-relaxed">{renderBold(d.text)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {analysis.channelHint && (
          <div className="mt-5 pt-4 border-t border-[var(--rule)]">
            <p className="text-[12px] text-ink-soft leading-relaxed">
              <span className="font-bold text-ink">チャネル比較： </span>
              {renderBold(analysis.channelHint)}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
