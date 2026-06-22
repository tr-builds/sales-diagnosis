type Props = {
  title: string;
  eyebrow?: string;              // タイトル上部の小ラベル（例: "Affiliate · サンプル商店"）
  subtitle?: string;             // タイトル下部の補足
  periodLabel?: string;          // 例: "2026/05/01 ～ 2026/05/31"
  comparisonLabel?: string;      // 例: "比較：前年同期"
  updatedAt?: string;            // 例: "2026/05/28 11:00"
  right?: React.ReactNode;       // 月切替などの追加コントロール
};

export function PageHeader({ title, eyebrow, subtitle, periodLabel, comparisonLabel, updatedAt, right }: Props) {
  return (
    <header className="px-8 py-5 border-b border-[var(--rule)] bg-paper">
      <div className="flex items-center justify-between gap-6 flex-wrap">
        <div className="min-w-0">
          {eyebrow && (
            <div className="num text-[11px] font-bold text-[var(--orange)] tracking-wider mb-1">{eyebrow}</div>
          )}
          <h1 className="text-[26px] font-bold tracking-tight text-ink leading-tight">{title}</h1>
          {subtitle && (
            <p className="mt-1 text-[13px] text-ink-muted leading-relaxed max-w-3xl">{subtitle}</p>
          )}
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {periodLabel && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 border border-[var(--rule)] rounded-md bg-paper">
              <CalendarIcon />
              <span className="num text-[13px] text-ink-soft">{periodLabel}</span>
            </div>
          )}
          {comparisonLabel && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 border border-[var(--rule)] rounded-md bg-paper text-[13px] text-ink-soft">
              {comparisonLabel}
              <ChevronDownIcon />
            </div>
          )}
          {right}
          {updatedAt && (
            <div className="text-[11px] text-ink-muted">
              最終更新 <span className="num">{updatedAt}</span>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

export function SectionHeader({
  eyebrow,
  title,
  hint,
  right,
}: {
  eyebrow?: string;
  title: string;
  hint?: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-6 mb-4">
      <div className="min-w-0">
        <div className="flex items-baseline gap-3">
          {eyebrow && (
            <span className="num text-[12px] font-bold text-[var(--orange)] tracking-wider">{eyebrow}</span>
          )}
          <h2 className="text-[16px] font-bold text-ink tracking-tight">{title}</h2>
        </div>
        {hint && (
          <p className="mt-1 text-[12px] text-ink-muted leading-relaxed">{hint}</p>
        )}
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  );
}

function CalendarIcon() {
  return (
    <svg className="w-4 h-4 text-ink-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
}

function ChevronDownIcon() {
  return (
    <svg className="w-4 h-4 text-ink-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}
