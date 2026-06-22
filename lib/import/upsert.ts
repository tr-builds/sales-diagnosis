import { getDb } from "../db";
import type {
  DailyOverallRow,
  MonthlyProductRow,
  RppItemRow,
  RppKeywordRow,
  RppDailyRow,
  AffiliateDailyRow,
  RmailMonthlyRow,
  OtherAdsDailyRow,
  NewRepeatDailyRow,
} from "./parsers";

export function upsertDailyOverall(storeId: number, rows: DailyOverallRow[]): number {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO daily_overall (store_id, date, sales, access, cvr, avg_price)
    VALUES (@store_id, @date, @sales, @access, @cvr, @avg_price)
    ON CONFLICT (store_id, date) DO UPDATE SET
      sales = excluded.sales,
      access = excluded.access,
      cvr = excluded.cvr,
      avg_price = excluded.avg_price
  `);
  const tx = db.transaction((items: DailyOverallRow[]) => {
    for (const r of items) stmt.run({ store_id: storeId, ...r });
  });
  tx(rows);
  return rows.length;
}

export function upsertMonthlyProduct(storeId: number, rows: MonthlyProductRow[]): number {
  const db = getDb();
  const upsertProduct = db.prepare(`
    INSERT INTO products (store_id, product_code, product_id, name, category)
    VALUES (@store_id, @product_code, @product_id, @name, @category)
    ON CONFLICT (store_id, product_code) DO UPDATE SET
      product_id = COALESCE(excluded.product_id, products.product_id),
      name = COALESCE(excluded.name, products.name),
      category = COALESCE(excluded.category, products.category)
    RETURNING id
  `);
  const upsertMonthly = db.prepare(`
    INSERT INTO monthly_product (
      store_id, product_id, year_month, sales, access, cvr, orders,
      new_orders, repeat_orders,
      review_count, review_score
    )
    VALUES (
      @store_id, @product_pk, @year_month, @sales, @access, @cvr, @orders,
      @new_orders, @repeat_orders,
      @review_count, @review_score
    )
    ON CONFLICT (product_id, year_month) DO UPDATE SET
      sales = excluded.sales,
      access = excluded.access,
      cvr = excluded.cvr,
      orders = excluded.orders,
      new_orders = excluded.new_orders,
      repeat_orders = excluded.repeat_orders,
      review_count = excluded.review_count,
      review_score = excluded.review_score
  `);
  const tx = db.transaction((items: MonthlyProductRow[]) => {
    for (const r of items) {
      const result = upsertProduct.get({
        store_id: storeId,
        product_code: r.product_code,
        product_id: r.product_id,
        name: r.product_name,
        category: r.category,
      }) as { id: number };
      upsertMonthly.run({
        store_id: storeId,
        product_pk: result.id,
        year_month: r.year_month,
        sales: r.sales,
        access: r.access,
        cvr: r.cvr,
        orders: r.orders,
        new_orders: r.new_orders,
        repeat_orders: r.repeat_orders,
        review_count: r.review_count,
        review_score: r.review_score,
      });
    }
  });
  tx(rows);
  return rows.length;
}

export function upsertRppItem(storeId: number, rows: RppItemRow[]): number {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO rpp_item (
      store_id, product_code, period_start, period_end,
      bid_price, product_cpc,
      impressions, clicks, cost, sales, orders, ctr, cvr, roas
    )
    VALUES (
      @store_id, @product_code, @period_start, @period_end,
      @bid_price, @product_cpc,
      NULL, @clicks, @cost, @sales, @orders, @ctr, @cvr, @roas
    )
    ON CONFLICT (store_id, product_code, period_start, period_end) DO UPDATE SET
      bid_price = excluded.bid_price,
      product_cpc = excluded.product_cpc,
      clicks = excluded.clicks,
      cost = excluded.cost,
      sales = excluded.sales,
      orders = excluded.orders,
      ctr = excluded.ctr,
      cvr = excluded.cvr,
      roas = excluded.roas
  `);
  const tx = db.transaction((items: RppItemRow[]) => {
    for (const r of items) stmt.run({ store_id: storeId, ...r });
  });
  tx(rows);
  return rows.length;
}

export function upsertRppKeyword(storeId: number, rows: RppKeywordRow[]): number {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO rpp_keyword (
      store_id, keyword, product_code, product_url, period_start, period_end,
      bid_price, impressions, clicks, cost, sales, orders, ctr, cvr, roas
    )
    VALUES (
      @store_id, @keyword, @product_code, @product_url, @period_start, @period_end,
      @bid_price, NULL, @clicks, @cost, @sales, @orders, @ctr, @cvr, @roas
    )
    ON CONFLICT (store_id, keyword, product_code, period_start, period_end) DO UPDATE SET
      product_url = excluded.product_url,
      bid_price = excluded.bid_price,
      clicks = excluded.clicks,
      cost = excluded.cost,
      sales = excluded.sales,
      orders = excluded.orders,
      ctr = excluded.ctr,
      cvr = excluded.cvr,
      roas = excluded.roas
  `);
  const tx = db.transaction((items: RppKeywordRow[]) => {
    for (const r of items) stmt.run({ store_id: storeId, ...r });
  });
  tx(rows);
  return rows.length;
}

/** TDA キャンペーン別 期間集計 */
export function upsertTDACampaign(storeId: number, rows: import("./parsers").TdaCampaignRow[]): number {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO tda_campaign_period (
      store_id, campaign_id, campaign_name, period_start, period_end,
      impressions, cost, clicks, ctr, cpc, vimp_cost, orders, sales, roas,
      new_orders, new_sales, existing_orders, existing_sales
    )
    VALUES (
      @store_id, @campaign_id, @campaign_name, @period_start, @period_end,
      @impressions, @cost, @clicks, @ctr, @cpc, @vimp_cost, @orders, @sales, @roas,
      @new_orders, @new_sales, @existing_orders, @existing_sales
    )
    ON CONFLICT (store_id, campaign_id, period_start, period_end) DO UPDATE SET
      campaign_name = excluded.campaign_name,
      impressions = excluded.impressions,
      cost = excluded.cost,
      clicks = excluded.clicks,
      ctr = excluded.ctr,
      cpc = excluded.cpc,
      vimp_cost = excluded.vimp_cost,
      orders = excluded.orders,
      sales = excluded.sales,
      roas = excluded.roas,
      new_orders = excluded.new_orders,
      new_sales = excluded.new_sales,
      existing_orders = excluded.existing_orders,
      existing_sales = excluded.existing_sales
  `);
  const tx = db.transaction((items: import("./parsers").TdaCampaignRow[]) => {
    for (const r of items) stmt.run({ store_id: storeId, ...r });
  });
  tx(rows);
  return rows.length;
}

export function upsertRppDaily(storeId: number, rows: RppDailyRow[]): number {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO rpp_daily (store_id, date, clicks, cost, sales, orders, impressions)
    VALUES (@store_id, @date, @clicks, @cost, @sales, @orders, NULL)
    ON CONFLICT (store_id, date) DO UPDATE SET
      clicks = excluded.clicks,
      cost = excluded.cost,
      sales = excluded.sales,
      orders = excluded.orders
  `);
  const tx = db.transaction((items: RppDailyRow[]) => {
    for (const r of items) stmt.run({ store_id: storeId, ...r });
  });
  tx(rows);
  return rows.length;
}

export function upsertAffiliate(storeId: number, rows: AffiliateDailyRow[]): number {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO affiliate_daily (store_id, product_code, date, sales, orders, commission)
    VALUES (@store_id, @product_code, @date, @sales, @orders, @commission)
    ON CONFLICT (store_id, product_code, date) DO UPDATE SET
      sales = excluded.sales,
      orders = excluded.orders,
      commission = excluded.commission
  `);
  const tx = db.transaction((items: AffiliateDailyRow[]) => {
    for (const r of items) stmt.run({ store_id: storeId, ...r });
  });
  tx(rows);
  return rows.length;
}

export function upsertRmailMonthly(storeId: number, rows: RmailMonthlyRow[]): number {
  // 月次データを「月初の日付」として rmail_daily に格納
  const db = getDb();
  // 新カラムを ensure（既存DBへの後方互換）
  for (const col of ["send_count", "sent", "opened", "open_rate", "conv_rate", "sales_per_send"]) {
    try {
      const type = col === "open_rate" || col === "conv_rate" || col === "sales_per_send" ? "REAL" : "INTEGER";
      db.exec(`ALTER TABLE rmail_daily ADD COLUMN ${col} ${type}`);
    } catch {
      // already exists
    }
  }
  const stmt = db.prepare(`
    INSERT INTO rmail_daily (store_id, date, clicks, sales, orders, send_count, sent, opened, open_rate, conv_rate, sales_per_send)
    VALUES (@store_id, @date, @clicks, @sales, @orders, @send_count, @sent, @opened, @open_rate, @conv_rate, @sales_per_send)
    ON CONFLICT (store_id, date) DO UPDATE SET
      clicks = excluded.clicks,
      sales = excluded.sales,
      orders = excluded.orders,
      send_count = excluded.send_count,
      sent = excluded.sent,
      opened = excluded.opened,
      open_rate = excluded.open_rate,
      conv_rate = excluded.conv_rate,
      sales_per_send = excluded.sales_per_send
  `);
  const tx = db.transaction((items: RmailMonthlyRow[]) => {
    for (const r of items) {
      stmt.run({
        store_id: storeId,
        date: `${r.year_month}-01`,
        clicks: r.clicks,
        sales: r.sales,
        orders: r.orders,
        send_count: r.send_count,
        sent: r.sent,
        opened: r.opened,
        open_rate: r.open_rate,
        conv_rate: r.conv_rate,
        sales_per_send: r.sales_per_send,
      });
    }
  });
  tx(rows);
  return rows.length;
}

/** TDA/CPA など、その他広告日次（ad_type 別） */
export function upsertOtherAdsDaily(storeId: number, adType: string, rows: OtherAdsDailyRow[]): number {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO other_ads_daily (store_id, ad_type, date, impressions, clicks, cost, sales)
    VALUES (@store_id, @ad_type, @date, @impressions, @clicks, @cost, @sales)
    ON CONFLICT (store_id, ad_type, date) DO UPDATE SET
      impressions = excluded.impressions,
      clicks = excluded.clicks,
      cost = excluded.cost,
      sales = excluded.sales
  `);
  const tx = db.transaction((items: OtherAdsDailyRow[]) => {
    for (const r of items) {
      stmt.run({ store_id: storeId, ad_type: adType, ...r });
    }
  });
  tx(rows);
  return rows.length;
}

/** 流入元別 日次アクセス（C-1） */
export function upsertAccessSourceDaily(storeId: number, rows: import("./parsers").AccessSourceDailyRow[]): number {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO access_source_daily (store_id, date, source, access, unique_access)
    VALUES (@store_id, @date, @source, @access, @unique_access)
    ON CONFLICT (store_id, date, source) DO UPDATE SET
      access = excluded.access,
      unique_access = excluded.unique_access
  `);
  const tx = db.transaction((items: import("./parsers").AccessSourceDailyRow[]) => {
    for (const r of items) stmt.run({ store_id: storeId, ...r });
  });
  tx(rows);
  return rows.length;
}

/** 検索KW別 日次アクセス（C-1） */
export function upsertAccessKeywordDaily(storeId: number, rows: import("./parsers").AccessKeywordDailyRow[]): number {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO access_keyword_daily (store_id, date, keyword, access)
    VALUES (@store_id, @date, @keyword, @access)
    ON CONFLICT (store_id, date, keyword) DO UPDATE SET
      access = excluded.access
  `);
  const tx = db.transaction((items: import("./parsers").AccessKeywordDailyRow[]) => {
    for (const r of items) stmt.run({ store_id: storeId, ...r });
  });
  tx(rows);
  return rows.length;
}

/** 新規 vs リピート 日次 */
export function upsertNewRepeatDaily(storeId: number, rows: NewRepeatDailyRow[]): number {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO new_repeat_daily (store_id, date, sales, new_sales, r1, r2, r3, r4)
    VALUES (@store_id, @date, @sales, @new_sales, @r1, @r2, @r3, @r4)
    ON CONFLICT (store_id, date) DO UPDATE SET
      sales = excluded.sales,
      new_sales = excluded.new_sales,
      r1 = excluded.r1, r2 = excluded.r2, r3 = excluded.r3, r4 = excluded.r4
  `);
  const tx = db.transaction((items: NewRepeatDailyRow[]) => {
    for (const r of items) {
      stmt.run({ store_id: storeId, ...r });
    }
  });
  tx(rows);
  return rows.length;
}
