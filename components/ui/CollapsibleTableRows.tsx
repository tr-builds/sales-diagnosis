"use client";

import { useState } from "react";

/**
 * テーブルの「上位N件だけ表示し、残りは折りたたむ」ための行ラッパ。
 * children には残り行（<tr>...）を渡す。トグルボタンは colSpan で1行ぶち抜き。
 */
type Props = {
  children: React.ReactNode;
  count: number;
  colSpan: number;
  /** 単位の名詞（既定: 商品）。例: "キャンペーン" */
  noun?: string;
  /** 開いたときのボタン文言（既定: 上位N{noun}だけ表示する）。明示で上書き可 */
  openLabel?: string;
};

export function CollapsibleTableRows({ children, count, colSpan, noun = "商品", openLabel }: Props) {
  const [open, setOpen] = useState(false);
  if (count <= 0) return null;
  return (
    <>
      {open && children}
      <tr>
        <td colSpan={colSpan} className="p-0">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="w-full py-3 text-[12px] font-semibold text-[var(--orange)] hover:bg-[var(--surface)]/40 border-t border-[var(--rule)] transition-colors"
          >
            {open ? (openLabel ?? "上位10商品だけ表示する ▲") : `残り ${count} ${noun}を表示する ▼`}
          </button>
        </td>
      </tr>
    </>
  );
}
