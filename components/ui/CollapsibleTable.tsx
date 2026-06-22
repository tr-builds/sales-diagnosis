"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

type Props = {
  totalRows: number;
  defaultVisible?: number;
  // 表ヘッダ＋全行をあらかじめレンダリングして渡す（最初のN行のみ表示用 + 全行表示用、両方）
  visibleSection: React.ReactNode;    // 折りたたみ時に見える部分（table 含む）
  fullSection: React.ReactNode;       // 展開時に見える部分（table 含む）
};

/**
 * Server Component から使えるシンプルな折りたたみコンテナ。
 * 「visible」と「full」両バージョンの React.ReactNode を受け取り、トグルで切り替える。
 */
export function CollapsibleTable({ totalRows, defaultVisible = 10, visibleSection, fullSection }: Props) {
  const [expanded, setExpanded] = useState(false);
  const hidden = Math.max(0, totalRows - defaultVisible);

  return (
    <div>
      {expanded ? fullSection : visibleSection}
      {hidden > 0 && (
        <div className="border-t border-[var(--rule)] px-5 py-3 bg-[var(--paper-warm)] text-center">
          <button
            onClick={() => setExpanded((v) => !v)}
            className={cn(
              "text-[13px] font-semibold px-4 py-1.5 rounded-md transition-colors",
              expanded
                ? "bg-[var(--surface)] text-ink-soft hover:bg-[var(--surface-2)]"
                : "bg-[var(--navy)] text-white hover:bg-[var(--navy-soft)]"
            )}
          >
            {expanded ? "折りたたむ" : `すべて表示（残り ${hidden} 件）`}
          </button>
        </div>
      )}
    </div>
  );
}
