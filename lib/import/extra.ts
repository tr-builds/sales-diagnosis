/**
 * scraper/extra/ 配下で取得したデータを DB に投入するためのパーサ＆upsert
 *  - RPP product/keyword settings (CPC snapshot)
 *  - 価格履歴
 *  - クーポン
 *  - 楽天イベント
 */
import fs from "node:fs";
import path from "node:path";
import { getDb } from "../db";
import { readCsv, parseInt0 } from "./csv";

// ---------------------------------------------------------------
// A1: RPP 商品/KW 設定 CPC スナップショット
// ---------------------------------------------------------------

export function upsertRppProductCpcSnapshot(storeId: number, csvPath: string, snapshotDate: string): number {
  const rows = readCsv(csvPath);
  // ヘッダ: コントロールカラム, 商品管理番号, 商品名, 価格, 商品URL, 商品CPC, 除外登録済み商品
  const header = rows.find((r) => r.includes("商品管理番号") && r.includes("商品CPC"));
  if (!header) return 0;
  const idxCode = header.findIndex((c) => c === "商品管理番号");
  const idxCpc = header.findIndex((c) => c === "商品CPC");
  const idxActive = header.findIndex((c) => c === "除外登録済み商品");

  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO rpp_product_cpc_snapshot (store_id, product_id, product_code, snapshot_date, max_cpc, is_active)
    VALUES (@store_id, NULL, @code, @date, @cpc, @active)
    ON CONFLICT (store_id, product_code, snapshot_date) DO UPDATE SET
      max_cpc = excluded.max_cpc,
      is_active = excluded.is_active
  `);
  let n = 0;
  const tx = db.transaction(() => {
    const hi = rows.indexOf(header);
    for (let i = hi + 1; i < rows.length; i++) {
      const r = rows[i];
      const code = (r[idxCode] || "").trim();
      if (!code) continue;
      const cpc = parseInt0(r[idxCpc]);
      const excluded = (r[idxActive] || "").trim().toLowerCase();
      const isActive = excluded === "yes" ? 0 : 1;
      stmt.run({ store_id: storeId, code, date: snapshotDate, cpc, active: isActive });
      n++;
    }
  });
  tx();
  return n;
}

export function upsertRppKeywordCpcSnapshot(storeId: number, csvPath: string, snapshotDate: string): number {
  const rows = readCsv(csvPath);
  // ヘッダ: コントロールカラム, 商品管理番号, 商品名, 価格, 商品URL, 商品CPC, キーワード, キーワードCPC, 目安CPC
  const header = rows.find((r) => r.includes("キーワード") && r.includes("キーワードCPC"));
  if (!header) return 0;
  const idxKw = header.findIndex((c) => c === "キーワード");
  const idxCpc = header.findIndex((c) => c === "キーワードCPC");

  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO rpp_keyword_cpc_snapshot (store_id, keyword, snapshot_date, bid_price, is_active)
    VALUES (@store_id, @kw, @date, @cpc, 1)
    ON CONFLICT (store_id, keyword, snapshot_date) DO UPDATE SET
      bid_price = excluded.bid_price
  `);
  let n = 0;
  // 同KWが複数商品にまたがる → 最大入札額を採用
  const acc = new Map<string, number>();
  const hi = rows.indexOf(header);
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i];
    const kw = (r[idxKw] || "").trim();
    if (!kw) continue;
    const cpc = parseInt0(r[idxCpc]) ?? 0;
    const cur = acc.get(kw) ?? 0;
    if (cpc > cur) acc.set(kw, cpc);
  }
  const tx = db.transaction(() => {
    for (const [kw, cpc] of acc) {
      stmt.run({ store_id: storeId, kw, date: snapshotDate, cpc });
      n++;
    }
  });
  tx();
  return n;
}

// ---------------------------------------------------------------
// B2: 価格履歴
// ---------------------------------------------------------------

export function upsertPriceHistory(storeId: number, csvPath: string): number {
  const rows = readCsv(csvPath);
  // ヘッダ: 【商品】商品管理番号, ..., 【SKU】SKU管理番号, 【SKU】元値設定可否, 【SKU】実績のある販売価格, ..., 【SKU】直近掲載開始日, ...
  // 商品単位（先頭の商品管理番号）の現在価格として、SKU実績価格の最大を取る
  const header = rows.find((r) => r.some((c) => c.includes("商品管理番号")) && r.some((c) => c.includes("実績のある販売価格")));
  if (!header) return 0;
  const idxProd = header.findIndex((c) => c.includes("商品管理番号") && c.includes("【商品】"));
  const idxSku = header.findIndex((c) => c.includes("SKU管理番号"));
  const idxPrice = header.findIndex((c) => c.includes("実績のある販売価格"));
  const idxStart = header.findIndex((c) => c.includes("直近掲載開始日"));

  // 商品単位で最大価格を採用（バリエーション最大値）
  const acc = new Map<string, { price: number; date: string }>();
  const hi = rows.indexOf(header);
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i];
    const code = (r[idxProd] || "").trim();
    if (!code) continue;
    const price = parseInt0(r[idxPrice]) ?? 0;
    const startDate = (r[idxStart] || "").trim() || new Date().toISOString().slice(0, 10);
    const cur = acc.get(code);
    if (!cur || price > cur.price) acc.set(code, { price, date: startDate });
  }

  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO price_history (store_id, product_id, product_code, snapshot_date, price)
    VALUES (@store_id, NULL, @code, @date, @price)
    ON CONFLICT (store_id, product_code, snapshot_date) DO UPDATE SET
      price = excluded.price
  `);
  let n = 0;
  const tx = db.transaction(() => {
    for (const [code, v] of acc) {
      stmt.run({ store_id: storeId, code, date: v.date, price: v.price });
      n++;
    }
  });
  tx();
  return n;
}

// ---------------------------------------------------------------
// B4: クーポン
// ---------------------------------------------------------------

type CouponRow = {
  coupon_name?: string | null;
  start_at?: string | null;
  end_at?: string | null;
  discount_type?: string | null;
  discount_value?: number | null;
  acquired_count?: number | null;
  used_count?: number | null;
  target_type?: string | null;
  status?: string | null;
  coupon_code?: string | null;
};

export function upsertCoupons(storeId: number, jsonPath: string): number {
  const raw = fs.readFileSync(jsonPath, "utf-8");
  const items: CouponRow[] = JSON.parse(raw);
  const db = getDb();
  // 既存テーブルに UNIQUE 制約がないので、coupon_code+期間で重複排除
  db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS uq_coupons_code_start ON coupons(store_id, COALESCE(coupon_name, ''), COALESCE(start_at, ''));`);
  const stmt = db.prepare(`
    INSERT INTO coupons (store_id, coupon_name, discount_type, discount_value, start_at, end_at, target_type, acquired_count, used_count, source)
    VALUES (@store_id, @name, @dtype, @dval, @start, @end, @target, @acq, @use, 'scraper')
    ON CONFLICT (store_id, COALESCE(coupon_name, ''), COALESCE(start_at, '')) DO UPDATE SET
      discount_type = excluded.discount_type,
      discount_value = excluded.discount_value,
      end_at = excluded.end_at,
      target_type = excluded.target_type,
      acquired_count = excluded.acquired_count,
      used_count = excluded.used_count
  `);
  let n = 0;
  const tx = db.transaction(() => {
    for (const c of items) {
      if (!c.coupon_name && !c.start_at) continue;
      stmt.run({
        store_id: storeId,
        name: c.coupon_name ?? null,
        dtype: c.discount_type ?? null,
        dval: c.discount_value ?? null,
        start: c.start_at ?? null,
        end: c.end_at ?? null,
        target: c.target_type ?? null,
        acq: c.acquired_count ?? null,
        use: c.used_count ?? null,
      });
      n++;
    }
  });
  tx();
  return n;
}

// ---------------------------------------------------------------
// B5: 楽天イベント
// ---------------------------------------------------------------

type EventRow = {
  event_id: number;
  title: string;
  start_date: string;
  end_date: string;
  start_time?: string | null;
  end_time?: string | null;
  category_name?: string | null;
};

export function upsertRakutenEvents(jsonPath: string): number {
  const raw = fs.readFileSync(jsonPath, "utf-8");
  const items: EventRow[] = JSON.parse(raw);
  const db = getDb();
  db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS uq_rakuten_events_name ON rakuten_events(event_name, start_at);`);
  const stmt = db.prepare(`
    INSERT INTO rakuten_events (event_name, start_at, end_at, category, source)
    VALUES (@name, @start, @end, @cat, 'api')
    ON CONFLICT (event_name, start_at) DO UPDATE SET
      end_at = excluded.end_at,
      category = excluded.category
  `);
  let n = 0;
  const tx = db.transaction(() => {
    for (const e of items) {
      const startAt = e.start_time ? `${e.start_date} ${e.start_time.slice(0, 5)}` : e.start_date;
      const endAt = e.end_time ? `${e.end_date} ${e.end_time.slice(0, 5)}` : e.end_date;
      const category = categorize(e.title, e.category_name);
      stmt.run({ name: e.title.slice(0, 200), start: startAt, end: endAt, cat: category });
      n++;
    }
  });
  tx();
  return n;
}

function categorize(title: string, raw?: string | null): string {
  const t = title;
  if (t.includes("マラソン")) return "marathon";
  if (t.includes("スーパーSALE") || t.includes("スーパーセール")) return "super_sale";
  if (t.includes("5と0") || t.includes("カードの日")) return "point_day";
  if (t.includes("ワンダフル")) return "wonderful_day";
  if (t.includes("ご愛顧感謝")) return "loyalty";
  return raw || "other";
}
