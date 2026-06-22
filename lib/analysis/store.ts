import { getDb } from "../db";

export type Store = {
  id: number;
  name: string;
  rakuten_shop_code: string | null;
};

export function getAllStores(): Store[] {
  return getDb().prepare("SELECT id, name, rakuten_shop_code FROM stores ORDER BY id").all() as Store[];
}

export function getStoreById(id: number): Store | null {
  return getDb().prepare("SELECT id, name, rakuten_shop_code FROM stores WHERE id = ?").get(id) as
    | Store
    | null;
}

/**
 * 店舗で利用可能な年月のリストを返す（monthly_product から）
 */
export function getAvailableYearMonths(storeId: number): string[] {
  const rows = getDb()
    .prepare(
      `SELECT DISTINCT year_month FROM monthly_product WHERE store_id = ? ORDER BY year_month DESC`,
    )
    .all(storeId) as Array<{ year_month: string }>;
  return rows.map((r) => r.year_month);
}

/**
 * monthly_product から両年揃っている年月だけを返す（昨対分析に使える月）
 */
export function getYearMonthsWithYoY(storeId: number): string[] {
  const all = getAvailableYearMonths(storeId);
  const set = new Set(all);
  return all.filter((ym) => {
    const [y, m] = ym.split("-").map(Number);
    return set.has(`${y - 1}-${String(m).padStart(2, "0")}`);
  });
}
