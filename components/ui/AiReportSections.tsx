/**
 * AI 分析リポートのセクション群を統一スタイルで描画する共通コンポーネント。
 * AiCommentBox の children に渡して使用する。
 *
 * 使い方:
 *   <AiCommentBox tone={r.tone} title="AI 〇〇分析リポート" headline={r.headline}>
 *     <AiReportSections sections={r.sections} />
 *   </AiCommentBox>
 */
import type { ReportSection } from "@/lib/analysis/reportTypes";

type Props = {
  sections: ReportSection[];
};

export function AiReportSections({ sections }: Props) {
  return (
    <div className="space-y-5 mt-3">
      {sections.map((sec, i) => (
        <div key={i} className="border-l-2 border-[var(--rule-strong)] pl-4">
          <div className="flex items-baseline gap-2 mb-2">
            {sec.eyebrow && (
              <span className="num text-[11px] font-bold text-[var(--orange)] tracking-wider">{sec.eyebrow}</span>
            )}
            <h4 className="text-[14px] font-bold text-ink">{sec.heading}</h4>
          </div>
          <div className="space-y-2">
            {sec.paragraphs.map((p, j) => (
              <p
                key={j}
                className="text-[12px] text-ink-soft leading-relaxed"
                dangerouslySetInnerHTML={{
                  __html: p.replace(/\*\*([^*]+)\*\*/g, '<strong class="text-ink font-bold">$1</strong>'),
                }}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
