// scraper/extra で取得した追加データをまとめてインポート
//   - RPP product/keyword CPC snapshot
//   - 価格履歴
//   - クーポン
//   - 楽天イベント
//
// 使い方: npx tsx scripts/import-extra.ts <store-name> <extra-out-dir>
// 例:     npx tsx scripts/import-extra.ts サンプル商店 path/to/scraper/out

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { initSchema, ensureStore } from "../lib/db/init";
import {
  upsertRppProductCpcSnapshot,
  upsertRppKeywordCpcSnapshot,
  upsertPriceHistory,
  upsertCoupons,
  upsertRakutenEvents,
} from "../lib/import/extra";

const [storeName, extraDir] = process.argv.slice(2);
if (!storeName || !extraDir) {
  console.error("Usage: tsx scripts/import-extra.ts <store-name> <extra-out-dir>");
  process.exit(1);
}
const root = path.resolve(extraDir);
if (!fs.existsSync(root)) {
  console.error(`Directory not found: ${root}`);
  process.exit(1);
}

initSchema();
const storeId = ensureStore(storeName);
console.log(`Store '${storeName}' id=${storeId}`);

const today = new Date().toISOString().slice(0, 10);

// --- RPP CPC snapshot ---
const rppDir = path.join(root, "rpp_settings");
if (fs.existsSync(rppDir)) {
  const prod = path.join(rppDir, "rpp_product_settings.csv");
  const kw = path.join(rppDir, "rpp_keyword_settings.csv");
  if (fs.existsSync(prod)) {
    const n = upsertRppProductCpcSnapshot(storeId, prod, today);
    console.log(`  [rpp_product_cpc_snapshot] ${n} rows (date=${today})`);
  }
  if (fs.existsSync(kw)) {
    const n = upsertRppKeywordCpcSnapshot(storeId, kw, today);
    console.log(`  [rpp_keyword_cpc_snapshot] ${n} rows (date=${today})`);
  }
} else {
  console.log("  [skip] rpp_settings/ not found");
}

// --- 価格履歴（ZIP内のCSV）---
const priceDir = path.join(root, "price_history");
if (fs.existsSync(priceDir)) {
  const zips = fs.readdirSync(priceDir).filter((f) => f.endsWith(".zip"));
  for (const z of zips) {
    const zp = path.join(priceDir, z);
    const extractDir = path.join(priceDir, "extracted");
    fs.mkdirSync(extractDir, { recursive: true });
    try {
      execSync(`unzip -o "${zp}" -d "${extractDir}"`, { stdio: "ignore" });
      const csvs = fs.readdirSync(extractDir).filter((f) => f.endsWith(".csv"));
      for (const c of csvs) {
        const n = upsertPriceHistory(storeId, path.join(extractDir, c));
        console.log(`  [price_history] ${c}: ${n} rows`);
      }
    } catch (e) {
      console.error(`  [err] ${z}: ${(e as Error).message}`);
    }
  }
} else {
  console.log("  [skip] price_history/ not found");
}

// --- クーポン ---
const cpDir = path.join(root, "coupons");
if (fs.existsSync(cpDir)) {
  const jsons = fs.readdirSync(cpDir).filter((f) => f.endsWith(".json")).sort().reverse(); // 最新を優先
  if (jsons.length > 0) {
    const n = upsertCoupons(storeId, path.join(cpDir, jsons[0]));
    console.log(`  [coupons] ${jsons[0]}: ${n} rows`);
  }
} else {
  console.log("  [skip] coupons/ not found");
}

// --- 楽天イベント ---
const evDir = path.join(root, "rakuten_events");
if (fs.existsSync(evDir)) {
  const jsons = fs.readdirSync(evDir).filter((f) => f.endsWith(".json")).sort().reverse();
  if (jsons.length > 0) {
    const n = upsertRakutenEvents(path.join(evDir, jsons[0]));
    console.log(`  [rakuten_events] ${jsons[0]}: ${n} rows`);
  }
} else {
  console.log("  [skip] rakuten_events/ not found");
}

console.log("\n[done]");
