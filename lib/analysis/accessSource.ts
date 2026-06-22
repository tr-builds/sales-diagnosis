import { getDb } from "../db";

export type AccessSourceMonthly = {
  source: string;
  access: number;
  unique_access: number;
};

/** 指定月の流入元別 月内合計 */
export function getAccessSourcesForMonth(storeId: number, yearMonth: string): AccessSourceMonthly[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT source,
              SUM(COALESCE(access, 0)) AS access,
              SUM(COALESCE(unique_access, 0)) AS unique_access
       FROM access_source_daily
       WHERE store_id = ? AND substr(date, 1, 7) = ?
       GROUP BY source
       ORDER BY access DESC`,
    )
    .all(storeId, yearMonth) as AccessSourceMonthly[];
}

export type AccessKeywordMonthly = {
  keyword: string;
  access: number;
};

/** 指定月の検索KW別 月内合計 */
export function getAccessKeywordsForMonth(storeId: number, yearMonth: string, limit: number = 30): AccessKeywordMonthly[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT keyword,
              SUM(COALESCE(access, 0)) AS access
       FROM access_keyword_daily
       WHERE store_id = ? AND substr(date, 1, 7) = ?
       GROUP BY keyword
       ORDER BY access DESC
       LIMIT ?`,
    )
    .all(storeId, yearMonth, limit) as AccessKeywordMonthly[];
}
