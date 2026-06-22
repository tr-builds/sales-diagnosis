"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

type Memo = {
  id: number;
  event_id: number;
  memo_text: string;
  created_at: string;
  updated_at: string;
};

type Props = {
  eventId: number;
};

export function EventMemoList({ eventId }: Props) {
  const [memos, setMemos] = useState<Memo[]>([]);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [editText, setEditText] = useState("");
  const [loading, setLoading] = useState(false);

  const load = async () => {
    try {
      const res = await fetch(`/api/event-memos?eventId=${eventId}`);
      const data = await res.json();
      setMemos(data.memos ?? []);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    load();
  }, [eventId]);

  const addMemo = async () => {
    if (!draft.trim()) return;
    setLoading(true);
    try {
      await fetch("/api/event-memos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId, memoText: draft.trim() }),
      });
      setDraft("");
      await load();
    } finally {
      setLoading(false);
    }
  };

  const updateMemo = async (id: number) => {
    if (!editText.trim()) return;
    setLoading(true);
    try {
      await fetch("/api/event-memos", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, memoText: editText.trim() }),
      });
      setEditing(null);
      setEditText("");
      await load();
    } finally {
      setLoading(false);
    }
  };

  const deleteMemo = async (id: number) => {
    if (!confirm("このメモを削除しますか？")) return;
    setLoading(true);
    try {
      await fetch(`/api/event-memos?id=${id}`, { method: "DELETE" });
      await load();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mt-4 border-t border-[var(--rule)] pt-3">
      <div className="flex items-center justify-between mb-2">
        <span className="text-[11px] font-bold text-ink-muted tracking-wider uppercase">
          メモ ({memos.length})
        </span>
      </div>
      {memos.length > 0 && (
        <ul className="space-y-2 mb-3">
          {memos.map((m) => (
            <li key={m.id} className="bg-[var(--paper-warm)] rounded-md p-2.5 border border-[var(--rule)]">
              {editing === m.id ? (
                <div>
                  <textarea
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    rows={3}
                    className="w-full text-[13px] border border-[var(--rule)] rounded p-2 bg-paper focus:outline-none focus:ring-2 focus:ring-[var(--orange)]/30"
                  />
                  <div className="flex justify-end gap-2 mt-1.5">
                    <button onClick={() => { setEditing(null); setEditText(""); }} className="text-[11px] text-ink-muted hover:text-ink px-2 py-1">キャンセル</button>
                    <button
                      onClick={() => updateMemo(m.id)}
                      disabled={loading}
                      className="text-[11px] font-bold bg-[var(--orange)] text-white px-3 py-1 rounded-md hover:bg-[var(--orange-dark)] disabled:opacity-50"
                    >
                      保存
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-[13px] text-ink-soft leading-relaxed whitespace-pre-wrap">{m.memo_text}</p>
                  <div className="flex items-center justify-between mt-1.5">
                    <span className="text-[10px] text-ink-faint num">
                      {new Date(m.created_at).toLocaleString("ja-JP")}
                      {m.updated_at !== m.created_at && " (編集済)"}
                    </span>
                    <div className="flex gap-1.5">
                      <button onClick={() => { setEditing(m.id); setEditText(m.memo_text); }} className="text-[11px] text-blue hover:underline">編集</button>
                      <button onClick={() => deleteMemo(m.id)} className="text-[11px] text-[var(--red)] hover:underline">削除</button>
                    </div>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="このイベントの所感・気づきをメモ"
          rows={2}
          className={cn(
            "flex-1 text-[13px] border border-[var(--rule)] rounded-md p-2 bg-paper",
            "focus:outline-none focus:ring-2 focus:ring-[var(--orange)]/30 focus:border-[var(--orange)]"
          )}
        />
        <button
          onClick={addMemo}
          disabled={loading || !draft.trim()}
          className="self-end text-[12px] font-bold bg-[var(--orange)] text-white px-4 py-2 rounded-md hover:bg-[var(--orange-dark)] disabled:opacity-50 whitespace-nowrap"
        >
          メモを追加 +
        </button>
      </div>
    </div>
  );
}
