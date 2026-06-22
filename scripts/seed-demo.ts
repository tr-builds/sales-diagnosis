/**
 * デモ用シードスクリプト
 *   実行: npx tsx scripts/seed-demo.ts
 *   → data/sales-diagnosis.db に「サンプル商店」1店舗ぶんの架空データを投入する。
 *
 * ここで入れる数値はすべて決定的に生成した架空のサンプル（実在店舗の売上ではない）。
 * 売上下落が分かるよう、途中で意図的にアクセスとCVRを落としてある。
 */
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const DB_PATH = path.join(ROOT, "data", "sales-diagnosis.db");
const SCHEMA = fs.readFileSync(path.join(ROOT, "lib", "db", "schema.sql"), "utf-8");

// 決定的な擬似乱数（再現性のため seed 固定の LCG）
let _s = 123456789;
const rnd = () => (_s = (_s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const jitter = (base: number, pct: number) => Math.round(base * (1 + (rnd() - 0.5) * 2 * pct));

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
fs.rmSync(DB_PATH, { force: true });
const db = new Database(DB_PATH);
db.pragma("foreign_keys = ON");
db.exec(SCHEMA);

// --- 店舗 ---
const storeId = db
  .prepare("INSERT INTO stores (name, rakuten_shop_code, shop_url) VALUES (?, ?, ?)")
  .run("サンプル商店", "sample-shop", "https://item.rakuten.co.jp/sample-shop/").lastInsertRowid as number;

// --- 商品 ---
const products = [
  ["P001", "サンプル玄米茶 ティーバッグ 50P", "お茶"],
  ["P002", "サンプル抹茶ラテ スティック 30本", "お茶"],
  ["P003", "サンプルほうじ茶 リーフ 100g", "お茶"],
  ["P004", "サンプル緑茶 ペットボトル 24本", "飲料"],
  ["P005", "サンプルギフトセット 化粧箱入り", "ギフト"],
  ["P006", "サンプル水出し緑茶 ティーバッグ 20P", "お茶"],
];
const insProduct = db.prepare(
  "INSERT INTO products (store_id, product_code, product_id, name, category) VALUES (?, ?, ?, ?, ?)"
);
const productIds: number[] = products.map(
  (p, i) => insProduct.run(storeId, p[0], `100${i}`, p[1], p[2]).lastInsertRowid as number
);

// --- 日次の店舗全体実績（直近120日。60日目以降に意図的なアクセス急落）---
const insDaily = db.prepare(
  "INSERT INTO daily_overall (store_id, date, sales, access, cvr, avg_price, orders) VALUES (?, ?, ?, ?, ?, ?, ?)"
);
const start = new Date("2026-02-01T00:00:00Z");
for (let d = 0; d < 120; d++) {
  const day = new Date(start.getTime() + d * 86400000);
  const ymd = day.toISOString().slice(0, 10);
  const dropped = d >= 60; // 売上下落フェーズ
  const access = jitter(dropped ? 1900 : 3200, 0.15);
  const cvr = +(jitter(dropped ? 220 : 310, 0.12) / 10000).toFixed(4); // 2.2% / 3.1%
  const avgPrice = jitter(3400, 0.08);
  const orders = Math.max(1, Math.round(access * cvr));
  const sales = orders * avgPrice;
  insDaily.run(storeId, ymd, sales, access, cvr, avgPrice, orders);
}

// --- 月次の商品別実績 ---
const insMonthly = db.prepare(
  `INSERT INTO monthly_product (store_id, product_id, year_month, sales, access, cvr, orders,
     unique_purchase_count, review_count, review_score) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
);
for (const ym of ["2026-03", "2026-04", "2026-05"]) {
  productIds.forEach((pid, i) => {
    const access = jitter(900 - i * 90, 0.2);
    const cvr = +(jitter(280, 0.2) / 10000).toFixed(4);
    const orders = Math.max(1, Math.round(access * cvr));
    insMonthly.run(storeId, pid, ym, orders * jitter(3200, 0.1), access, cvr, orders,
      Math.round(orders * 0.8), 40 + i * 12, +(4.2 + rnd() * 0.6).toFixed(1));
  });
}

// --- RPP 日次広告 ---
const insRpp = db.prepare(
  "INSERT INTO rpp_daily (store_id, date, impressions, clicks, cost, sales, orders) VALUES (?, ?, ?, ?, ?, ?, ?)"
);
for (let d = 0; d < 120; d++) {
  const ymd = new Date(start.getTime() + d * 86400000).toISOString().slice(0, 10);
  const clicks = jitter(180, 0.2);
  const cost = clicks * jitter(45, 0.1);
  const orders = Math.max(0, Math.round(clicks * 0.04));
  insRpp.run(storeId, ymd, clicks * jitter(22, 0.15), clicks, cost, orders * jitter(3300, 0.1), orders);
}

// --- R-Mail（メルマガ）---
const insMail = db.prepare(
  `INSERT INTO rmail_daily (store_id, date, clicks, sales, orders, send_count, sent, opened, open_rate, conv_rate, sales_per_send)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
);
for (const ymd of ["2026-03-10", "2026-04-08", "2026-05-12"]) {
  const sent = jitter(8500, 0.05);
  const opened = Math.round(sent * 0.28);
  const orders = Math.round(opened * 0.03);
  insMail.run(storeId, ymd, opened, orders * 3300, orders, 1, sent, opened,
    28.0, 3.0, +((orders * 3300) / sent).toFixed(2));
}

// --- 店舗目標 ---
const insTarget = db.prepare(
  "INSERT INTO targets (store_id, year_month, sales_target, access_target, cvr_target, avg_price_target) VALUES (?, ?, ?, ?, ?, ?)"
);
for (const ym of ["2026-03", "2026-04", "2026-05"]) {
  insTarget.run(storeId, ym, 9000000, 90000, 0.03, 3400);
}

// --- 楽天イベント ---
const insEvent = db.prepare(
  "INSERT INTO rakuten_events (event_name, start_at, end_at, category) VALUES (?, ?, ?, ?)"
);
insEvent.run("スーパーSALE（サンプル）", "2026-03-04", "2026-03-11", "sale");
insEvent.run("お買い物マラソン（サンプル）", "2026-04-09", "2026-04-16", "marathon");

console.log(`✅ デモDB生成: ${DB_PATH}`);
console.log(`   店舗1 / 商品${products.length} / 日次120日 / 月次3ヶ月（すべて架空サンプル）`);
db.close();
