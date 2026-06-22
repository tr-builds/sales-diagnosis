"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

type Props = {
  channel: string;       // 'seo', 'ads', 'affiliate' 等
  yearMonth: string;     // 'YYYY-MM'
  title?: string;        // 既定: "店長メモ"
  placeholder?: string;
};

export function ChannelMemoBox({ channel, yearMonth, title = "店長メモ", placeholder = "このチャネルの所感・気づきを記録（保存はチャネル×月で1件）" }: Props) {
  const [text, setText] = useState("");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const res = await fetch(`/api/channel-memos?channel=${encodeURIComponent(channel)}&yearMonth=${yearMonth}`);
      const data = await res.json();
      if (data.memo) {
        setText(data.memo.memo_text);
        setSavedAt(data.memo.updated_at);
      } else {
        setText("");
        setSavedAt(null);
      }
      setDirty(false);
    } catch (e) { console.error(e); }
  };

  useEffect(() => { load(); }, [channel, yearMonth]);

  const save = async () => {
    setSaving(true);
    try {
      await fetch("/api/channel-memos", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel, yearMonth, memoText: text }),
      });
      await load();
    } finally { setSaving(false); }
  };

  return (
    <div className="bg-paper border border-[var(--rule)] rounded-lg p-5">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="inline-block w-1 h-4 bg-[var(--orange)] rounded-sm" />
          <span className="text-[13px] font-bold text-ink">{title}（{yearMonth}）</span>
        </div>
        <div className="flex items-center gap-2">
          {savedAt && !dirty && <span className="text-[11px] text-ink-muted">保存済 {new Date(savedAt).toLocaleString("ja-JP")}</span>}
          {dirty && <span className="text-[11px] text-[var(--amber-deep)] font-medium">未保存</span>}
          <button
            onClick={save}
            disabled={!dirty || saving}
            className={cn(
              "text-[11px] font-bold px-3 py-1.5 rounded-md transition-colors",
              dirty ? "bg-[var(--orange)] text-white hover:bg-[var(--orange-dark)]" : "bg-[var(--surface)] text-ink-muted cursor-not-allowed"
            )}
          >
            保存
          </button>
        </div>
      </div>
      <textarea
        value={text}
        onChange={(e) => { setText(e.target.value); setDirty(true); }}
        placeholder={placeholder}
        rows={4}
        className="w-full bg-[var(--paper-warm)] border border-[var(--rule)] rounded-md px-3 py-2.5 text-[13px] text-ink-soft leading-relaxed resize-none focus:outline-none focus:ring-2 focus:ring-[var(--orange)]/30 focus:border-[var(--orange)] placeholder:text-ink-faint"
      />
      <p className="mt-2 text-[11px] text-ink-faint">※ 1チャネル × 1月で1メモ。次月になると新しいメモエリアになります。</p>
    </div>
  );
}
