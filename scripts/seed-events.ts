/**
 * 楽天市場の公式イベント期間を rakuten_events テーブルに seed する。
 * B5 scraper の実装が完了したら、scraper 経由で日次更新する想定。
 * MVP用に、お買い物マラソン・スーパーセール・5と0のつく日（毎月の対象日）を
 * 2025〜2026 の主要日付で seed。手元で実データに合わせて加筆可能。
 */
import { initSchema } from "../lib/db/init";
import { getDb } from "../lib/db";

initSchema();
const db = getDb();

type Ev = { name: string; start: string; end: string; category: string };
const events: Ev[] = [
  // お買い物マラソン（2025）
  { name: "お買い物マラソン 2025/03", start: "2025-03-04 20:00", end: "2025-03-11 01:59", category: "marathon" },
  { name: "お買い物マラソン 2025/04", start: "2025-04-09 20:00", end: "2025-04-16 01:59", category: "marathon" },
  { name: "お買い物マラソン 2025/05 前半", start: "2025-05-09 20:00", end: "2025-05-16 01:59", category: "marathon" },
  { name: "お買い物マラソン 2025/05 後半", start: "2025-05-23 20:00", end: "2025-05-28 01:59", category: "marathon" },
  // お買い物マラソン（2026）
  { name: "お買い物マラソン 2026/03", start: "2026-03-04 20:00", end: "2026-03-11 01:59", category: "marathon" },
  { name: "お買い物マラソン 2026/04", start: "2026-04-09 20:00", end: "2026-04-16 01:59", category: "marathon" },
  { name: "お買い物マラソン 2026/05 前半", start: "2026-05-09 20:00", end: "2026-05-16 01:59", category: "marathon" },
  { name: "お買い物マラソン 2026/05 後半", start: "2026-05-23 20:00", end: "2026-05-28 01:59", category: "marathon" },
  // 楽天スーパーセール（2025/2026 主要）
  { name: "楽天スーパーセール 2025/03", start: "2025-03-04 20:00", end: "2025-03-11 01:59", category: "super_sale" },
  { name: "楽天スーパーセール 2025/06", start: "2025-06-04 20:00", end: "2025-06-11 01:59", category: "super_sale" },
  { name: "楽天スーパーセール 2025/09", start: "2025-09-04 20:00", end: "2025-09-11 01:59", category: "super_sale" },
  { name: "楽天スーパーセール 2025/12", start: "2025-12-04 20:00", end: "2025-12-11 01:59", category: "super_sale" },
  { name: "楽天スーパーセール 2026/03", start: "2026-03-04 20:00", end: "2026-03-11 01:59", category: "super_sale" },
];

const stmt = db.prepare(`
  INSERT OR REPLACE INTO rakuten_events (event_name, start_at, end_at, category, source)
  VALUES (?, ?, ?, ?, 'seed')
`);
// 重複排除のためIDで管理せず、名前+期間で一意に近づける
db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS uq_rakuten_events_name ON rakuten_events(event_name, start_at);`);
const tx = db.transaction(() => {
  for (const e of events) stmt.run(e.name, e.start, e.end, e.category);
});
tx();
console.log(`Seeded ${events.length} events.`);
