import fs from "node:fs";
import iconv from "iconv-lite";

/**
 * CSV を読み込んで2次元配列にする。
 * - ファイルがSJISならUTF-8に変換
 * - BOM除去
 * - クォート対応のシンプルなCSVパーサ
 */
export function readCsv(filePath: string): string[][] {
  const buf = fs.readFileSync(filePath);
  const encoding = detectEncoding(buf);
  let text = encoding === "sjis" ? iconv.decode(buf, "Shift_JIS") : buf.toString("utf-8");
  // BOM除去
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  // CRLF → LF
  text = text.replace(/\r\n?/g, "\n");
  return parseCsv(text);
}

function detectEncoding(buf: Buffer): "utf-8" | "sjis" {
  // UTF-8 BOM
  if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) return "utf-8";
  // 簡易判定：UTF-8として妥当性チェック
  try {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    decoder.decode(buf.subarray(0, Math.min(buf.length, 4096)));
    // 日本語が含まれるかチェック（UTF-8の3バイト文字）
    return "utf-8";
  } catch {
    return "sjis";
  }
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(field);
        field = "";
      } else if (ch === "\n") {
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
      } else {
        field += ch;
      }
    }
  }
  // 最終行
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/** 指定したヘッダー列（部分一致）を含む行のインデックスを返す */
export function findHeaderRow(rows: string[][], markers: string[]): number {
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (markers.every((m) => row.some((c) => c.includes(m)))) {
      return i;
    }
  }
  return -1;
}

/** 「3.65」「3.65%」「3,000」などを数値化。空・"-" は null */
export function parseNumber(s: string | undefined): number | null {
  if (s == null) return null;
  const trimmed = s.trim();
  if (trimmed === "" || trimmed === "-" || trimmed === "—") return null;
  const cleaned = trimmed.replace(/[,円位%％]/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

/** 整数化（売上・アクセス数など） */
export function parseInt0(s: string | undefined): number | null {
  const n = parseNumber(s);
  if (n == null) return null;
  return Math.round(n);
}

/** "2026/04/01" → "2026-04-01" */
export function parseDate(s: string | undefined): string | null {
  if (!s) return null;
  const m = s.trim().match(/^(\d{4})[\/\-年](\d{1,2})[\/\-月](\d{1,2})/);
  if (!m) return null;
  const yyyy = m[1];
  const mm = m[2].padStart(2, "0");
  const dd = m[3].padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/** "2026年04月" → "2026-04" */
export function parseYearMonth(s: string | undefined): string | null {
  if (!s) return null;
  const m = s.trim().match(/(\d{4})[\/\-年](\d{1,2})/);
  if (!m) return null;
  return `${m[1]}-${m[2].padStart(2, "0")}`;
}
