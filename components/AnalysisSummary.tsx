import Link from "next/link";
import type { AutoSummary, SummaryFinding, ActionItem } from "@/lib/analysis/summary";
import { cn } from "@/lib/utils";

function dotColor(t: SummaryFinding["type"]) {
  return {
    positive: "bg-[var(--green)]",
    negative: "bg-[var(--red)]",
    warning: "bg-[var(--amber)]",
    neutral: "bg-[var(--ink-faint)]",
  }[t];
}

function priorityBadge(p: ActionItem["priority"]) {
  const map = {
    high: { label: "優先：高", cls: "bg-[var(--red-soft)] text-[var(--red-deep)]" },
    medium: { label: "優先：中", cls: "bg-[var(--amber-soft)] text-[var(--amber-deep)]" },
    low: { label: "優先：低", cls: "bg-[var(--green-soft)] text-[var(--green-deep)]" },
  };
  const v = map[p];
  return (
    <span className={cn("inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold tracking-wider", v.cls)}>
      {v.label}
    </span>
  );
}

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

function statusIcon(status: AutoSummary["status"]) {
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

function statusBgClass(status: AutoSummary["status"]) {
  return {
    alert: "bg-[var(--red-soft)]/40 border-[var(--red)]/30",
    warning: "bg-[var(--amber-soft)]/40 border-[var(--amber)]/30",
    good: "bg-[var(--green-soft)]/40 border-[var(--green)]/30",
  }[status];
}

export function AnalysisSummary({ summary }: { summary: AutoSummary }) {
  return (
    <div className="grid lg:grid-cols-3 gap-4">
      {/* 左：ヘッドライン＋分析 */}
      <div className="lg:col-span-2 bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
        <div className="flex items-center gap-2 px-5 py-2.5 bg-[var(--blue-soft)] border-b border-[var(--rule)]">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-bold tracking-wider bg-[var(--blue)] text-white">
            AI 分析
          </span>
          <span className="text-[11px] text-[var(--blue-deep)] font-semibold">
            売上分解メソドロジに基づく自動分析
          </span>
        </div>

        <div className="px-6 py-5">
          {/* Headline with status icon */}
          <div className={cn("flex items-start gap-4 p-4 border rounded-lg mb-5", statusBgClass(summary.status))}>
            {statusIcon(summary.status)}
            <div>
              <p className="text-[16px] font-bold text-ink leading-relaxed">
                {renderBold(summary.headline)}
              </p>
              <p className="mt-2 text-[13px] text-ink-soft leading-relaxed">
                {renderBold(summary.diagnosis)}
              </p>
            </div>
          </div>

          {/* Findings */}
          {summary.findings.length > 0 && (
            <div>
              <div className="eyebrow mb-2.5">分析の根拠</div>
              <ul className="space-y-2.5">
                {summary.findings.map((f, i) => (
                  <li key={i} className="flex gap-3 text-[13px] text-ink-soft leading-relaxed">
                    <span className={cn("shrink-0 mt-1.5 w-1.5 h-1.5 rounded-full", dotColor(f.type))} />
                    <span>{renderBold(f.text)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* 右：ネクストアクション */}
      <div className="bg-paper border border-[var(--rule)] rounded-lg overflow-hidden">
        <div className="flex items-center gap-2 px-5 py-2.5 bg-[var(--green-soft)] border-b border-[var(--rule)]">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-bold tracking-wider bg-[var(--green)] text-white">
            次のアクション
          </span>
          <span className="text-[11px] text-[var(--green-deep)] font-semibold">
            優先度順
          </span>
        </div>
        <ul className="divide-y divide-[var(--rule)]">
          {summary.actions.map((a, i) => (
            <li key={i} className="px-5 py-4">
              <div className="flex items-center gap-2 mb-1.5">
                {priorityBadge(a.priority)}
                <span className="text-[10px] font-semibold text-ink-muted tracking-wider uppercase">
                  {a.category}
                </span>
              </div>
              <div className="text-[14px] font-bold text-ink leading-snug">{a.title}</div>
              {a.detail && (
                <p className="mt-1.5 text-[12px] text-ink-soft leading-relaxed">
                  {renderBold(a.detail)}
                </p>
              )}
              {a.link && (
                <Link
                  href={a.link.href}
                  className="mt-2 inline-flex items-center gap-1 text-[12px] font-semibold text-blue hover:underline"
                >
                  {a.link.label} →
                </Link>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
