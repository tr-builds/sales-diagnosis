// CSV 一括取り込みスクリプト
// 使い方: npx tsx scripts/import-csv.ts <store-name> <csv-dir>
// ディレクトリは再帰的に探索（集計用/{全体用,商品別,広告別} などの階層もOK）

import fs from "node:fs";
import path from "node:path";
import { initSchema, ensureStore } from "../lib/db/init";
import {
  parseDailyOverall,
  parseItemList,
  parseRppItem,
  parseRppKeyword,
  parseRppDaily,
  parseAffiliatePending,
  parseRmailMonthly,
  parseCPA,
  parseTDA,
  parseTDACampaign,
  parseAccessSource,
  parseAccessKeyword,
  parseNewRepeatDaily,
} from "../lib/import/parsers";
import {
  upsertDailyOverall,
  upsertMonthlyProduct,
  upsertRppItem,
  upsertRppKeyword,
  upsertRppDaily,
  upsertAffiliate,
  upsertRmailMonthly,
  upsertOtherAdsDaily,
  upsertTDACampaign,
  upsertAccessSourceDaily,
  upsertAccessKeywordDaily,
  upsertNewRepeatDaily,
} from "../lib/import/upsert";

const args = process.argv.slice(2);
if (args.length < 2) {
  console.error("Usage: tsx scripts/import-csv.ts <store-name> <csv-dir>");
  process.exit(1);
}
const [storeName, csvDir] = args;
const absDir = path.resolve(csvDir);
if (!fs.existsSync(absDir)) {
  console.error(`Directory not found: ${absDir}`);
  process.exit(1);
}

initSchema();
const storeId = ensureStore(storeName);
console.log(`Store '${storeName}' id=${storeId}`);

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(full));
    else if (e.isFile() && e.name.toLowerCase().endsWith(".csv")) out.push(full);
  }
  return out;
}

const files = walk(absDir);
let totalRows = 0;

for (const full of files) {
  const f = path.basename(full);
  try {
    if (f.includes("日次_分析用レポート")) {
      const rows = parseDailyOverall(full);
      const n = upsertDailyOverall(storeId, rows);
      console.log(`  [daily_overall] ${f}: ${n} rows`);
      totalRows += n;
    } else if (f.toLowerCase().includes("item_list")) {
      const m = f.match(/(\d{4})(\d{2})/);
      const ymFallback = m ? `${m[1]}-${m[2]}` : undefined;
      const rows = parseItemList(full, ymFallback);
      const n = upsertMonthlyProduct(storeId, rows);
      const ym = rows[0]?.year_month ?? "?";
      console.log(`  [monthly_product] ${f} (${ym}): ${n} rows`);
      totalRows += n;
    } else if (f.startsWith("rpp_item_reports")) {
      const rows = parseRppItem(full);
      const n = upsertRppItem(storeId, rows);
      console.log(`  [rpp_item] ${f}: ${n} rows`);
      totalRows += n;
    } else if (f.startsWith("rpp_keyword_reports")) {
      const rows = parseRppKeyword(full);
      const n = upsertRppKeyword(storeId, rows);
      console.log(`  [rpp_keyword] ${f}: ${n} rows`);
      totalRows += n;
    } else if (f.startsWith("rpp_reports")) {
      const rows = parseRppDaily(full);
      const n = upsertRppDaily(storeId, rows);
      console.log(`  [rpp_daily] ${f}: ${n} rows`);
      totalRows += n;
    } else if (f.startsWith("pending")) {
      const rows = parseAffiliatePending(full);
      const n = upsertAffiliate(storeId, rows);
      console.log(`  [affiliate] ${f}: ${n} rows`);
      totalRows += n;
    } else if (f.startsWith("Rmail_")) {
      const rows = parseRmailMonthly(full);
      const n = upsertRmailMonthly(storeId, rows);
      console.log(`  [rmail_monthly] ${f}: ${n} rows`);
      totalRows += n;
    } else if (f.startsWith("CPA_scraped")) {
      const rows = parseCPA(full);
      const n = upsertOtherAdsDaily(storeId, "CPA", rows);
      console.log(`  [other_ads_daily:CPA] ${f}: ${n} rows`);
      totalRows += n;
    } else if (f.startsWith("TDA_PerformanceReport")) {
      // 日別レポート（集計単位: すべての広告）と キャンペーン別レポート の両方に対応
      const dailyRows = parseTDA(full);
      if (dailyRows.length > 0) {
        const n = upsertOtherAdsDaily(storeId, "TDA", dailyRows);
        console.log(`  [other_ads_daily:TDA] ${f}: ${n} rows`);
        totalRows += n;
      } else {
        const campRows = parseTDACampaign(full);
        if (campRows.length > 0) {
          const n = upsertTDACampaign(storeId, campRows);
          console.log(`  [tda_campaign_period] ${f}: ${n} rows`);
          totalRows += n;
        } else {
          console.log(`  [skip] ${f}: TDA レポート形式が認識できません`);
        }
      }
    } else if (f.startsWith("access_source") || f.includes("集客元")) {
      const rows = parseAccessSource(full);
      const n = upsertAccessSourceDaily(storeId, rows);
      console.log(`  [access_source_daily] ${f}: ${n} rows`);
      totalRows += n;
    } else if (f.startsWith("access_keyword") || f.includes("検索KW") || (f.includes("キーワード") && f.includes("アクセス"))) {
      const rows = parseAccessKeyword(full);
      const n = upsertAccessKeywordDaily(storeId, rows);
      console.log(`  [access_keyword_daily] ${f}: ${n} rows`);
      totalRows += n;
    } else if (f.startsWith("新規リピート_")) {
      const rows = parseNewRepeatDaily(full);
      const n = upsertNewRepeatDaily(storeId, rows);
      console.log(`  [new_repeat_daily] ${f}: ${n} rows`);
      totalRows += n;
    } else {
      console.log(`  [skip] ${f}: no matching parser`);
    }
  } catch (e) {
    console.error(`  [error] ${f}: ${(e as Error).message}`);
  }
}

console.log(`\nDone. Total rows upserted: ${totalRows}`);
