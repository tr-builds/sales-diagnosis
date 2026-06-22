import { readCsv, findHeaderRow, parseDate, parseInt0, parseNumber } from "./csv";

export type DailyOverallRow = {
  date: string;
  sales: number | null;
  access: number | null;
  cvr: number | null;
  avg_price: number | null;
};

export function parseDailyOverall(filePath: string): DailyOverallRow[] {
  const rows = readCsv(filePath);
  const headerIdx = findHeaderRow(rows, ["日付", "売上金額", "アクセス人数"]);
  if (headerIdx < 0) throw new Error(`Header not found in ${filePath}`);
  const header = rows[headerIdx];
  const col = (name: string) => header.findIndex((c) => c.includes(name));
  const idxDate = col("日付");
  const idxSales = col("売上金額");
  const idxAccess = col("アクセス人数");
  const idxCvr = col("転換率");
  const idxPrice = col("客単価");

  const out: DailyOverallRow[] = [];
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r[idxDate]) continue;
    const date = parseDate(r[idxDate]);
    if (!date) continue;
    out.push({
      date,
      sales: parseInt0(r[idxSales]),
      access: parseInt0(r[idxAccess]),
      cvr: parseNumber(r[idxCvr]),
      avg_price: parseInt0(r[idxPrice]),
    });
  }
  return out;
}

export type MonthlyProductRow = {
  year_month: string;
  product_id: string | null;
  product_code: string;
  product_name: string;
  category: string | null;
  sales: number | null;
  access: number | null;
  cvr: number | null;
  orders: number | null;
  new_orders: number | null;        // 新規購入件数（item_list の「新規購入件数」列）
  repeat_orders: number | null;     // リピート購入件数
  review_count: number | null;
  review_score: number | null;
};

/** item_list の「表示期間,YYYY年MM月DD日から…」から年月を取得 */
function detectYearMonthFromFile(rows: string[][]): string | null {
  for (let i = 0; i < Math.min(rows.length, 8); i++) {
    const line = rows[i].join(" ");
    const m = line.match(/(\d{4})年(\d{1,2})月/);
    if (m) return `${m[1]}-${m[2].padStart(2, "0")}`;
  }
  return null;
}

/** item_list (商品分析) を解析。年月はファイル内の表示期間ヘッダから取得。 */
export function parseItemList(filePath: string, fallbackYM?: string): MonthlyProductRow[] {
  const rows = readCsv(filePath);
  const detected = detectYearMonthFromFile(rows);
  const yearMonth = detected ?? fallbackYM;
  if (!yearMonth) throw new Error(`Year-month not detectable in ${filePath}`);
  const headerIdx = findHeaderRow(rows, ["商品管理番号", "売上", "アクセス人数"]);
  if (headerIdx < 0) throw new Error(`Header not found in ${filePath}`);
  const header = rows[headerIdx];
  const col = (name: string) => header.findIndex((c) => c.includes(name));
  const i = {
    pid: col("商品ID"),
    code: col("商品管理番号"),
    name: col("商品名"),
    cat: col("ジャンル"),
    sales: col("売上"),
    access: col("アクセス人数"),
    cvr: col("転換率"),
    orders: col("総購入件数"),
    newOrders: col("新規購入件数"),
    repeatOrders: col("リピート購入件数"),
    reviewCount: col("総レビュー数"),
    reviewScore: col("レビュー総合評価"),
  };
  const out: MonthlyProductRow[] = [];
  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    const code = row[i.code]?.trim();
    if (!code) continue;
    out.push({
      year_month: yearMonth,
      product_id: row[i.pid] || null,
      product_code: code,
      product_name: row[i.name] || "",
      category: row[i.cat] || null,
      sales: parseInt0(row[i.sales]),
      access: parseInt0(row[i.access]),
      cvr: parseNumber(row[i.cvr]),
      orders: parseInt0(row[i.orders]),
      new_orders: parseInt0(row[i.newOrders]),
      repeat_orders: parseInt0(row[i.repeatOrders]),
      review_count: parseInt0(row[i.reviewCount]),
      review_score: parseNumber(row[i.reviewScore]),
    });
  }
  return out;
}

export type RppItemRow = {
  period_start: string;
  period_end: string;
  product_code: string;
  bid_price: number | null;
  ctr: number | null;
  product_cpc: number | null;
  clicks: number | null;
  cost: number | null;
  sales: number | null;
  orders: number | null;
  cvr: number | null;
  roas: number | null;
};

/** 集計期間メタを探す（"YYYY-MM - YYYY-MM" or "YYYY-MM-DD - YYYY-MM-DD"） */
function detectPeriod(rows: string[][]): { start: string; end: string } {
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    const cell = rows[i].join(" ");
    // 日付フル
    const mFull = cell.match(/(\d{4})-(\d{2})-(\d{2})\s*-\s*(\d{4})-(\d{2})-(\d{2})/);
    if (mFull) return { start: `${mFull[1]}-${mFull[2]}-${mFull[3]}`, end: `${mFull[4]}-${mFull[5]}-${mFull[6]}` };
    // 月のみ
    const mMonth = cell.match(/(\d{4})-(\d{2})\s*-\s*(\d{4})-(\d{2})\b/);
    if (mMonth) {
      const lastDay = new Date(Number(mMonth[3]), Number(mMonth[4]), 0).getDate();
      return {
        start: `${mMonth[1]}-${mMonth[2]}-01`,
        end: `${mMonth[3]}-${mMonth[4]}-${String(lastDay).padStart(2, "0")}`,
      };
    }
  }
  throw new Error("Period not detectable");
}

export function parseRppItem(filePath: string): RppItemRow[] {
  const rows = readCsv(filePath);
  const { start: periodStart, end: periodEnd } = detectPeriod(rows);
  const headerIdx = findHeaderRow(rows, ["商品管理番号", "入札単価", "クリック数(合計)"]);
  if (headerIdx < 0) throw new Error(`Header not found in ${filePath}`);
  const header = rows[headerIdx];
  const col = (name: string) => header.findIndex((c) => c === name);
  const i = {
    code: col("商品管理番号"),
    bid: col("入札単価"),
    ctr: col("CTR(%)"),
    cpc: col("商品CPC"),
    clicks: col("クリック数(合計)"),
    cost: col("実績額(合計)"),
    sales: col("売上金額(合計720時間)"),
    orders: col("売上件数(合計720時間)"),
    cvr: col("CVR(合計720時間)(%)"),
    roas: col("ROAS(合計720時間)(%)"),
  };
  const out: RppItemRow[] = [];
  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    const code = row[i.code]?.trim();
    if (!code) continue;
    out.push({
      period_start: periodStart,
      period_end: periodEnd,
      product_code: code,
      bid_price: parseInt0(row[i.bid]),
      ctr: parseNumber(row[i.ctr]),
      product_cpc: parseInt0(row[i.cpc]),
      clicks: parseInt0(row[i.clicks]),
      cost: parseInt0(row[i.cost]),
      sales: parseInt0(row[i.sales]),
      orders: parseInt0(row[i.orders]),
      cvr: parseNumber(row[i.cvr]),
      roas: parseNumber(row[i.roas]),
    });
  }
  return out;
}

export type RppKeywordRow = {
  period_start: string;
  period_end: string;
  keyword: string;
  product_code: string | null;
  product_url: string | null;
  bid_price: number | null;
  clicks: number | null;
  cost: number | null;
  sales: number | null;
  orders: number | null;
  ctr: number | null;
  cvr: number | null;
  roas: number | null;
};

/**
 * RPP キーワードレポートをパース。
 *
 * CSV は (KW × 商品コード × 期間) で行が分かれているため、商品コードを含めて全行返す。
 * KW別合算が必要な箇所は SQL の GROUP BY で集計する。
 *
 * 列構成（位置ベース、ヘッダーが「キーワード」列のみで分岐するため）:
 *   0: 空, 1: 期間, 2: 商品URL, 3: 商品コード, 4: KW, 5: CPC?, 6: 順位, 7: 空, 8: インプ,
 *   9: クリック合計, 10: 実績額合計, 11: CPC?, 12: クリック720h, 13: 実績額720h, 14: クリック当日, ...
 *   ※実際は CSV ヘッダーから列を取得する
 */
export function parseRppKeyword(filePath: string): RppKeywordRow[] {
  const rows = readCsv(filePath);
  const { start: periodStart, end: periodEnd } = detectPeriod(rows);
  const headerIdx = findHeaderRow(rows, ["キーワード", "キーワードCPC", "クリック数(合計)"]);
  if (headerIdx < 0) throw new Error(`Header not found in ${filePath}`);
  const header = rows[headerIdx];
  const col = (name: string) => header.findIndex((c) => c === name);
  // 商品コード/URL列は、ヘッダー名が空のことが多いので位置から推測
  const colByContains = (kw: string) => header.findIndex((c) => c.includes(kw));
  const idxProductUrl = colByContains("商品URL");
  const idxProductCode = colByContains("商品管理番号");
  const i = {
    kw: col("キーワード"),
    bid: col("キーワードCPC"),
    ctr: col("CTR(%)"),
    clicks: col("クリック数(合計)"),
    cost: col("実績額(合計)"),
    sales: col("売上金額(合計720時間)"),
    orders: col("売上件数(合計720時間)"),
    cvr: col("CVR(合計720時間)(%)"),
    roas: col("ROAS(合計720時間)(%)"),
  };
  const out: RppKeywordRow[] = [];
  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    const kw = row[i.kw]?.trim();
    if (!kw) continue;
    const productCode = idxProductCode >= 0 ? (row[idxProductCode]?.trim() || null) : null;
    const productUrl = idxProductUrl >= 0 ? (row[idxProductUrl]?.trim() || null) : null;
    out.push({
      period_start: periodStart,
      period_end: periodEnd,
      keyword: kw,
      product_code: productCode,
      product_url: productUrl,
      bid_price: parseInt0(row[i.bid]),
      ctr: parseNumber(row[i.ctr]),
      clicks: parseInt0(row[i.clicks]),
      cost: parseInt0(row[i.cost]),
      sales: parseInt0(row[i.sales]),
      orders: parseInt0(row[i.orders]),
      cvr: parseNumber(row[i.cvr]),
      roas: parseNumber(row[i.roas]),
    });
  }
  return out;
}

export type RppDailyRow = {
  date: string;
  clicks: number | null;
  cost: number | null;
  sales: number | null;
  orders: number | null;
};

/** rpp_reports（すべての広告 日ごとに集計） */
export function parseRppDaily(filePath: string): RppDailyRow[] {
  const rows = readCsv(filePath);
  const headerIdx = findHeaderRow(rows, ["日付", "クリック数(合計)", "実績額(合計)"]);
  if (headerIdx < 0) throw new Error(`Header not found in ${filePath}`);
  const header = rows[headerIdx];
  const col = (name: string) => header.findIndex((c) => c === name);
  const i = {
    date: col("日付"),
    clicks: col("クリック数(合計)"),
    cost: col("実績額(合計)"),
    sales: col("売上金額(合計720時間)"),
    orders: col("売上件数(合計720時間)"),
  };
  const out: RppDailyRow[] = [];
  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    const d = parseDate(row[i.date]);
    if (!d) continue;
    out.push({
      date: d,
      clicks: parseInt0(row[i.clicks]),
      cost: parseInt0(row[i.cost]),
      sales: parseInt0(row[i.sales]),
      orders: parseInt0(row[i.orders]),
    });
  }
  return out;
}

export type AffiliateDailyRow = {
  date: string;
  product_code: string;
  sales: number;
  orders: number;
  commission: number;
};

/** pending.csv (アフィリエイト成果発生明細) を日次×商品別に集約 */
export function parseAffiliatePending(filePath: string): AffiliateDailyRow[] {
  const rows = readCsv(filePath);
  // 「成果発生日時,商品管理番号,...,売上金額,料率,成果報酬,ステータス」のヘッダを探す
  const headerIdx = findHeaderRow(rows, ["成果発生日時", "商品管理番号", "売上金額"]);
  if (headerIdx < 0) return [];
  const header = rows[headerIdx];
  const col = (name: string) => header.findIndex((c) => c.includes(name));
  const i = {
    dt: col("成果発生日時"),
    code: col("商品管理番号"),
    sales: col("売上金額"),
    commission: col("成果報酬"),
    status: col("ステータス"),
  };
  const acc = new Map<string, AffiliateDailyRow>();
  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    const dt = row[i.dt];
    const code = row[i.code]?.trim();
    if (!dt || !code) continue;
    const d = parseDate(dt);
    if (!d) continue;
    // ステータス: 0=未確定, 1=確定, 2=破棄 → 0と1を集計対象
    const st = row[i.status]?.trim();
    if (st === "2") continue;
    const key = `${d}__${code}`;
    const cur = acc.get(key) ?? { date: d, product_code: code, sales: 0, orders: 0, commission: 0 };
    cur.sales += parseInt0(row[i.sales]) ?? 0;
    cur.commission += parseInt0(row[i.commission]) ?? 0;
    cur.orders += 1;
    acc.set(key, cur);
  }
  return Array.from(acc.values());
}

/** TDA / CPA など、その他広告の日次行 */
export type OtherAdsDailyRow = {
  date: string;
  impressions: number | null;
  clicks: number | null;
  cost: number | null;
  sales: number | null;
};

/** CPA レポート（効果保証型広告）
 *  列: 日付, 効果保証型広告経由の売上, ご請求額, 料率, 確定／未確定
 *  - 売上 = 広告経由売上、cost = 請求額。impressions/clicks は CPA レポートに存在しない（null）
 *  - 「確定／未確定」は無視（未確定でも数値は信頼できる）
 */
export function parseCPA(filePath: string): OtherAdsDailyRow[] {
  const rows = readCsv(filePath);
  const headerIdx = findHeaderRow(rows, ["日付", "ご請求額"]);
  if (headerIdx < 0) return [];
  const header = rows[headerIdx];
  const col = (kw: string) => header.findIndex((c) => c.includes(kw));
  const idxDate = col("日付");
  const idxSales = header.findIndex((c) => c.includes("売上") && !c.includes("ご請求"));
  const idxCost = col("ご請求額");
  if (idxDate < 0 || idxSales < 0 || idxCost < 0) return [];
  const out: OtherAdsDailyRow[] = [];
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r[idxDate]) continue;
    const date = parseDate(r[idxDate]);
    if (!date) continue;
    out.push({
      date,
      impressions: null,
      clicks: null,
      cost: parseInt0(r[idxCost]),
      sales: parseInt0(r[idxSales]),
    });
  }
  return out;
}

/** TDA キャンペーン別レポート（集計単位: キャンペーン）
 *  ヘッダー: "日付","キャンペーンID","キャンペーン名","ビューアブルインプレッション数","実績額(円)","クリック数","CTR(...)","CPC(円)","Vimp単価(円)","売上件数(...)","売上金額(...)(円)","ROAS(...)(%)","新規顧客_売上件数","新規顧客_売上金額(円)","既存顧客_売上件数","既存顧客_売上金額(円)","市場外配信"
 *  - 日付列は「2026年05月01日‾2026年05月28日」のような期間文字列
 */
export type TdaCampaignRow = {
  campaign_id: string;
  campaign_name: string;
  period_start: string;       // YYYY-MM-DD
  period_end: string;
  impressions: number | null;
  cost: number | null;
  clicks: number | null;
  ctr: number | null;         // %
  cpc: number | null;
  vimp_cost: number | null;
  orders: number | null;
  sales: number | null;
  roas: number | null;        // %
  new_orders: number | null;
  new_sales: number | null;
  existing_orders: number | null;
  existing_sales: number | null;
};

export function parseTDACampaign(filePath: string): TdaCampaignRow[] {
  const rows = readCsv(filePath);
  const isCampaign = rows.some((r) => r.some((c) => c.includes("キャンペーン名")));
  if (!isCampaign) return [];
  const headerIdx = findHeaderRow(rows, ["日付", "キャンペーンID", "キャンペーン名"]);
  if (headerIdx < 0) return [];
  const header = rows[headerIdx];
  const col = (kw: string) => header.findIndex((c) => c.includes(kw));
  const idxDate = col("日付");
  const idxId = col("キャンペーンID");
  const idxName = col("キャンペーン名");
  const idxImp = col("ビューアブルインプレッション数");
  const idxCost = col("実績額");
  const idxClicks = col("クリック数");
  const idxCtr = col("CTR");
  const idxCpc = header.findIndex((c) => c === "CPC(円)" || (c.startsWith("CPC") && !c.includes("Vimp")));
  const idxVimp = col("Vimp単価");
  const idxOrders = col("売上件数");
  const idxSales = col("売上金額");
  const idxRoas = col("ROAS");
  const idxNewOrd = header.findIndex((c) => c.includes("新規顧客_売上件数"));
  const idxNewSales = header.findIndex((c) => c.includes("新規顧客_売上金額"));
  const idxExOrd = header.findIndex((c) => c.includes("既存顧客_売上件数"));
  const idxExSales = header.findIndex((c) => c.includes("既存顧客_売上金額"));
  const out: TdaCampaignRow[] = [];
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r[idxDate] || !r[idxId]) continue;
    // 日付列の解析：「2026年05月01日‾2026年05月28日」 or 単一日付
    const dateStr = r[idxDate];
    const m = dateStr.match(/(\d{4})年(\d{1,2})月(\d{1,2})日[‾〜~～-]+(\d{4})年(\d{1,2})月(\d{1,2})日/);
    let period_start: string | null = null;
    let period_end: string | null = null;
    if (m) {
      period_start = `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
      period_end = `${m[4]}-${m[5].padStart(2, "0")}-${m[6].padStart(2, "0")}`;
    } else {
      // 単一日付
      period_start = parseDate(dateStr);
      period_end = period_start;
    }
    if (!period_start || !period_end) continue;
    out.push({
      campaign_id: String(r[idxId]).trim(),
      campaign_name: String(r[idxName] ?? "").trim(),
      period_start,
      period_end,
      impressions: idxImp >= 0 ? parseInt0(r[idxImp]) : null,
      cost: idxCost >= 0 ? parseInt0(r[idxCost]) : null,
      clicks: idxClicks >= 0 ? parseInt0(r[idxClicks]) : null,
      ctr: idxCtr >= 0 ? parseNumber(r[idxCtr]) : null,
      cpc: idxCpc >= 0 ? parseInt0(r[idxCpc]) : null,
      vimp_cost: idxVimp >= 0 ? parseNumber(r[idxVimp]) : null,
      orders: idxOrders >= 0 ? parseInt0(r[idxOrders]) : null,
      sales: idxSales >= 0 ? parseInt0(r[idxSales]) : null,
      roas: idxRoas >= 0 ? parseNumber(r[idxRoas]) : null,
      new_orders: idxNewOrd >= 0 ? parseInt0(r[idxNewOrd]) : null,
      new_sales: idxNewSales >= 0 ? parseInt0(r[idxNewSales]) : null,
      existing_orders: idxExOrd >= 0 ? parseInt0(r[idxExOrd]) : null,
      existing_sales: idxExSales >= 0 ? parseInt0(r[idxExSales]) : null,
    });
  }
  return out;
}

/** TDA レポート（属性・行動ターゲティング広告、Shift_JIS、上部にメタ情報あり）
 *  ヘッダー: "日付","ビューアブルインプレッション数","実績額(円)","クリック数",...,"売上金額(...)(円)",...
 *  - 集計単位「すべての広告 / 日ごとに集計」のファイルのみ取り込み（キャンペーン別はヘッダーに「キャンペーン名」が入る）
 */
export function parseTDA(filePath: string): OtherAdsDailyRow[] {
  const rows = readCsv(filePath);
  // "キャンペーン名" がヘッダーにあるならキャンペーン別 → 日次集計ではないので skip
  const isCampaignReport = rows.some((r) => r.some((c) => c.includes("キャンペーン名")));
  if (isCampaignReport) return [];
  const headerIdx = findHeaderRow(rows, ["日付", "ビューアブルインプレッション数"]);
  if (headerIdx < 0) return [];
  const header = rows[headerIdx];
  const col = (kw: string) => header.findIndex((c) => c.includes(kw));
  const idxDate = col("日付");
  const idxImp = col("ビューアブルインプレッション数");
  const idxCost = col("実績額");
  const idxClicks = col("クリック数");
  const idxSales = header.findIndex((c) => c.includes("売上金額"));
  if (idxDate < 0) return [];
  const out: OtherAdsDailyRow[] = [];
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r[idxDate]) continue;
    const date = parseDate(r[idxDate]);
    if (!date) continue;
    out.push({
      date,
      impressions: idxImp >= 0 ? parseInt0(r[idxImp]) : null,
      clicks: idxClicks >= 0 ? parseInt0(r[idxClicks]) : null,
      cost: idxCost >= 0 ? parseInt0(r[idxCost]) : null,
      sales: idxSales >= 0 ? parseInt0(r[idxSales]) : null,
    });
  }
  return out;
}

/** 新規 vs リピート 日次（店舗全体）
 *  ヘッダー: date, sales, new, r1, r2, r3, r4
 *   - new: 新規顧客売上、r1..r4: リピート回数別の売上
 */
export type NewRepeatDailyRow = {
  date: string;
  sales: number | null;       // 当日売上合計
  new_sales: number | null;   // 新規顧客売上
  r1: number | null;
  r2: number | null;
  r3: number | null;
  r4: number | null;
};

/** 流入元別 日次アクセス（C-1）
 *  楽天 RMS「店舗カルテ→アクセス分析→集客元別」の CSV を想定。
 *  ヘッダー名は楽天 RMS の実装に依存するため、複数パターンを柔軟に検出する。
 *  典型的な列： 日付, 集客元（楽天検索/カテゴリ/楽天TOP/メルマガ/直接 等）, アクセス数
 */
export type AccessSourceDailyRow = {
  date: string;
  source: string;
  access: number | null;
  unique_access: number | null;
};

export function parseAccessSource(filePath: string): AccessSourceDailyRow[] {
  const rows = readCsv(filePath);
  const headerIdx = findHeaderRow(rows, ["日付", "集客"]);
  if (headerIdx < 0) {
    // 別パターン：「流入元」表記
    const alt = findHeaderRow(rows, ["日付", "流入元"]);
    if (alt < 0) return [];
    return _parseAccessSourceFromHeader(rows, alt);
  }
  return _parseAccessSourceFromHeader(rows, headerIdx);
}

function _parseAccessSourceFromHeader(rows: string[][], headerIdx: number): AccessSourceDailyRow[] {
  const header = rows[headerIdx];
  const idxDate = header.findIndex((c) => c.includes("日付"));
  const idxSrc = header.findIndex((c) => c.includes("集客元") || c.includes("流入元") || c.includes("流入経路"));
  const idxAccess = header.findIndex((c) => c.includes("アクセス") && !c.includes("ユニーク"));
  const idxUA = header.findIndex((c) => c.includes("ユニーク"));
  if (idxDate < 0 || idxSrc < 0) return [];
  const out: AccessSourceDailyRow[] = [];
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r[idxDate]) continue;
    const date = parseDate(r[idxDate]);
    if (!date) continue;
    const source = r[idxSrc]?.trim();
    if (!source) continue;
    out.push({
      date,
      source,
      access: idxAccess >= 0 ? parseInt0(r[idxAccess]) : null,
      unique_access: idxUA >= 0 ? parseInt0(r[idxUA]) : null,
    });
  }
  return out;
}

/** 検索KW別 日次アクセス（C-1 拡張）
 *  楽天 RMS「店舗カルテ→アクセス分析→検索キーワード」の CSV を想定。
 *  典型的な列： 日付, キーワード, アクセス数
 */
export type AccessKeywordDailyRow = {
  date: string;
  keyword: string;
  access: number | null;
};

export function parseAccessKeyword(filePath: string): AccessKeywordDailyRow[] {
  const rows = readCsv(filePath);
  const headerIdx = findHeaderRow(rows, ["日付", "キーワード"]);
  if (headerIdx < 0) return [];
  const header = rows[headerIdx];
  const idxDate = header.findIndex((c) => c.includes("日付"));
  const idxKw = header.findIndex((c) => c.includes("キーワード") || c.includes("検索KW"));
  const idxAccess = header.findIndex((c) => c.includes("アクセス"));
  if (idxDate < 0 || idxKw < 0) return [];
  const out: AccessKeywordDailyRow[] = [];
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r[idxDate]) continue;
    const date = parseDate(r[idxDate]);
    if (!date) continue;
    const kw = r[idxKw]?.trim();
    if (!kw) continue;
    out.push({
      date,
      keyword: kw,
      access: idxAccess >= 0 ? parseInt0(r[idxAccess]) : null,
    });
  }
  return out;
}

export function parseNewRepeatDaily(filePath: string): NewRepeatDailyRow[] {
  const rows = readCsv(filePath);
  const headerIdx = findHeaderRow(rows, ["date", "new", "r1"]);
  if (headerIdx < 0) return [];
  const header = rows[headerIdx];
  const col = (name: string) => header.findIndex((c) => c.trim() === name);
  const idx = {
    date: col("date"), sales: col("sales"), nw: col("new"),
    r1: col("r1"), r2: col("r2"), r3: col("r3"), r4: col("r4"),
  };
  if (idx.date < 0) return [];
  const out: NewRepeatDailyRow[] = [];
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r[idx.date]) continue;
    const date = parseDate(r[idx.date]);
    if (!date) continue;
    out.push({
      date,
      sales: parseInt0(r[idx.sales]),
      new_sales: parseInt0(r[idx.nw]),
      r1: parseInt0(r[idx.r1]),
      r2: parseInt0(r[idx.r2]),
      r3: parseInt0(r[idx.r3]),
      r4: parseInt0(r[idx.r4]),
    });
  }
  return out;
}

export type RmailMonthlyRow = {
  year_month: string;
  send_count: number;       // 配信回数
  sent: number;             // 送信数（通）
  opened: number;           // 開封数
  open_rate: number;        // 開封率(%)
  clicks: number;           // クリック数
  orders: number;           // 転換数
  conv_rate: number;        // 転換率(%)
  sales: number;            // 売上
  sales_per_send: number;   // 売上/通
};

/** R-Mail CrossDeviceMonthly を月次でパース。
 *   - ヘッダ: 年月, 区分, デバイス, メール種別, 保有数, 配信回数, 送信数, 開封数, 開封率(%), 送客数, 送客率(%), クリック数, お気に入り登録数, お気に入り登録率(%), 転換数, 転換率(%), 売上, 売上/通
 *   - 月の合計値は「区分=自店舗, デバイス=全体, メール種別=全体」の行を採用
 */
export function parseRmailMonthly(filePath: string): RmailMonthlyRow[] {
  const rows = readCsv(filePath);
  const headerIdx = findHeaderRow(rows, ["年月", "売上"]);
  if (headerIdx < 0) return [];
  const header = rows[headerIdx];
  const findCol = (name: string) => header.findIndex((c) => c.trim() === name || c.includes(name));
  const i = {
    ym: findCol("年月"),
    kind: findCol("区分"),
    device: findCol("デバイス"),
    mtype: findCol("メール種別"),
    sendCount: findCol("配信回数"),
    sent: findCol("送信数"),
    opened: findCol("開封数"),
    openRate: findCol("開封率"),
    clicks: findCol("クリック数"),
    orders: findCol("転換数"),
    convRate: findCol("転換率"),
    sales: findCol("売上"),
    salesPerSend: findCol("売上/通"),
  };

  // 「売上/通」は「売上」を含むため重複検出される。位置で補正
  // ヘッダ末尾2つが「売上」「売上/通」のはずなので、もし sales == salesPerSend なら売上を1個左に
  const trueSales = header.findIndex((c) => c.trim() === "売上");
  const truePerSend = header.findIndex((c) => c.trim() === "売上/通");
  if (trueSales >= 0) i.sales = trueSales;
  if (truePerSend >= 0) i.salesPerSend = truePerSend;

  const out: RmailMonthlyRow[] = [];
  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!row[i.ym]) continue;
    // 月の合計行のみ採用
    if ((row[i.kind] || "").trim() !== "自店舗") continue;
    if ((row[i.device] || "").trim() !== "全体") continue;
    if ((row[i.mtype] || "").trim() !== "全体") continue;
    const m = row[i.ym].match(/(\d{4})[\/\-年](\d{1,2})/);
    if (!m) continue;
    out.push({
      year_month: `${m[1]}-${m[2].padStart(2, "0")}`,
      send_count: parseInt0(row[i.sendCount]) ?? 0,
      sent: parseInt0(row[i.sent]) ?? 0,
      opened: parseInt0(row[i.opened]) ?? 0,
      open_rate: parseNumber(row[i.openRate]) ?? 0,
      clicks: parseInt0(row[i.clicks]) ?? 0,
      orders: parseInt0(row[i.orders]) ?? 0,
      conv_rate: parseNumber(row[i.convRate]) ?? 0,
      sales: parseInt0(row[i.sales]) ?? 0,
      sales_per_send: parseNumber(row[i.salesPerSend]) ?? 0,
    });
  }
  return out;
}
