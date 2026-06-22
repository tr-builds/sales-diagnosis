"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

type Props = {
  storageKey: string;
  placeholder?: string;
  context?: string; // 自動生成サマリの参考表示
};

const PLACEHOLDER_DEFAULT =
  "この期間の所感・施策メモ・社内共有事項を書き残せます。例：「客単価▲22%は値引きクーポンの効果。CVRは＋23%で施策は奏功」など。";

export function SummaryCard({ storageKey, placeholder = PLACEHOLDER_DEFAULT, context }: Props) {
  const [value, setValue] = useState("");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const data = JSON.parse(raw);
        setValue(data.text ?? "");
        setSavedAt(data.savedAt ?? null);
      } else {
        setValue("");
        setSavedAt(null);
      }
      setDirty(false);
    } catch {}
  }, [storageKey]);

  function save() {
    const now = new Date().toLocaleString("ja-JP");
    localStorage.setItem(storageKey, JSON.stringify({ text: value, savedAt: now }));
    setSavedAt(now);
    setDirty(false);
  }

  function clear() {
    if (!confirm("このサマリーを削除しますか？")) return;
    localStorage.removeItem(storageKey);
    setValue("");
    setSavedAt(null);
    setDirty(false);
  }

  return (
    <div className="bg-paper border border-[var(--rule)] rounded-lg p-5">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="inline-block w-1 h-4 bg-[var(--blue)] rounded-sm" />
          <span className="text-[13px] font-semibold text-ink">期間サマリー / 所感メモ</span>
        </div>
        <div className="flex items-center gap-2">
          {savedAt && !dirty && (
            <span className="text-[11px] text-ink-muted">保存済 {savedAt}</span>
          )}
          {dirty && <span className="text-[11px] text-amber font-medium">未保存</span>}
          {value && (
            <button
              onClick={clear}
              className="text-[11px] text-ink-muted hover:text-red px-2 py-1 rounded"
            >
              削除
            </button>
          )}
          <button
            onClick={save}
            disabled={!dirty}
            className={cn(
              "text-[11px] font-semibold px-3 py-1.5 rounded-md transition-colors",
              dirty
                ? "bg-[var(--blue)] text-white hover:bg-[var(--blue-deep)]"
                : "bg-[var(--surface)] text-ink-muted cursor-not-allowed",
            )}
          >
            保存
          </button>
        </div>
      </div>
      <textarea
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setDirty(true);
        }}
        placeholder={placeholder}
        rows={5}
        className="w-full bg-[var(--paper-warm)] border border-[var(--rule)] rounded-md px-3 py-2.5 text-[13px] text-ink-soft leading-relaxed resize-none focus:outline-none focus:ring-2 focus:ring-[var(--blue)]/30 focus:border-[var(--blue)] placeholder:text-ink-faint"
      />
      {context && (
        <p className="mt-2 text-[11px] text-ink-muted leading-relaxed">{context}</p>
      )}
      <p className="mt-2 text-[11px] text-ink-faint">
        ※ ブラウザのローカルに保存されます（ご利用端末のみ）。期間ごとに別保存。
      </p>
    </div>
  );
}
