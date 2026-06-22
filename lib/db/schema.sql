-- 売上下落原因特定ツール スキーマ
-- 既存 rms-dashboard scraper の CSV 出力を取り込む構造

-- 店舗マスタ
CREATE TABLE IF NOT EXISTS stores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  rakuten_shop_code TEXT,
  shop_url TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- 商品マスタ
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL REFERENCES stores(id),
  product_code TEXT NOT NULL,        -- 商品管理番号
  product_id TEXT,                   -- 楽天商品ID
  name TEXT,
  category TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (store_id, product_code)
);

-- 日次の店舗全体実績（daily_overall 由来）
CREATE TABLE IF NOT EXISTS daily_overall (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL REFERENCES stores(id),
  date TEXT NOT NULL,
  sales INTEGER,                     -- 売上(円)
  access INTEGER,                    -- アクセス人数
  cvr REAL,                          -- 転換率
  avg_price INTEGER,                 -- 客単価(円)
  orders INTEGER,                    -- 注文件数
  UNIQUE (store_id, date)
);

-- 月次の商品別実績（item_overall 由来）
CREATE TABLE IF NOT EXISTS monthly_product (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL REFERENCES stores(id),
  product_id INTEGER NOT NULL REFERENCES products(id),
  year_month TEXT NOT NULL,          -- YYYY-MM
  sales INTEGER,
  access INTEGER,
  cvr REAL,
  orders INTEGER,
  unique_purchase_count INTEGER,
  review_count INTEGER,
  review_score REAL,                 -- レビュー総合評価
  UNIQUE (product_id, year_month)
);

-- RPP 日次広告実績（rpp_daily 由来）
CREATE TABLE IF NOT EXISTS rpp_daily (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL REFERENCES stores(id),
  date TEXT NOT NULL,
  impressions INTEGER,
  clicks INTEGER,
  cost INTEGER,
  sales INTEGER,
  orders INTEGER,
  UNIQUE (store_id, date)
);

-- RPP 商品別実績（rpp_item 由来）
CREATE TABLE IF NOT EXISTS rpp_item (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL REFERENCES stores(id),
  product_id INTEGER REFERENCES products(id),
  product_code TEXT,
  period_start TEXT,
  period_end TEXT,
  bid_price INTEGER,
  product_cpc INTEGER,
  impressions INTEGER,
  clicks INTEGER,
  cost INTEGER,
  sales INTEGER,
  orders INTEGER,
  ctr REAL,
  cvr REAL,
  roas REAL,
  UNIQUE (store_id, product_code, period_start, period_end)
);

-- RPP キーワード別実績（rpp_keyword 由来）
CREATE TABLE IF NOT EXISTS rpp_keyword (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL REFERENCES stores(id),
  keyword TEXT NOT NULL,
  period_start TEXT,
  period_end TEXT,
  bid_price INTEGER,                 -- 入札額
  rank INTEGER,                      -- 平均掲載順位
  impressions INTEGER,
  clicks INTEGER,
  cost INTEGER,
  sales INTEGER,
  orders INTEGER,
  ctr REAL,
  cvr REAL,
  roas REAL,
  UNIQUE (store_id, keyword, period_start, period_end)
);

-- RPP 商品別 CPC 設定スナップショット（A1: 日次取得）
CREATE TABLE IF NOT EXISTS rpp_product_cpc_snapshot (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL REFERENCES stores(id),
  product_id INTEGER REFERENCES products(id),
  product_code TEXT,
  snapshot_date TEXT NOT NULL,
  max_cpc INTEGER,                   -- 上限CPC
  is_active INTEGER,                 -- 出稿中フラグ (0/1)
  UNIQUE (store_id, product_code, snapshot_date)
);

-- RPP キーワード別 CPC 設定スナップショット（A1: 日次取得）
CREATE TABLE IF NOT EXISTS rpp_keyword_cpc_snapshot (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL REFERENCES stores(id),
  keyword TEXT NOT NULL,
  snapshot_date TEXT NOT NULL,
  bid_price INTEGER,
  is_active INTEGER,
  UNIQUE (store_id, keyword, snapshot_date)
);

-- TDA / CPA 広告（簡略：種別と日次集計のみ）
CREATE TABLE IF NOT EXISTS other_ads_daily (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL REFERENCES stores(id),
  ad_type TEXT NOT NULL,             -- 'TDA' / 'CPA' など
  date TEXT NOT NULL,
  impressions INTEGER,
  clicks INTEGER,
  cost INTEGER,
  sales INTEGER,
  UNIQUE (store_id, ad_type, date)
);

-- R-Mail（メルマガ）配信日別効果
CREATE TABLE IF NOT EXISTS rmail_daily (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL REFERENCES stores(id),
  date TEXT NOT NULL,
  clicks INTEGER,
  sales INTEGER,
  orders INTEGER,
  send_count INTEGER,           -- 配信回数（その月の配信数）
  sent INTEGER,                 -- 送信数（通）
  opened INTEGER,               -- 開封数
  open_rate REAL,               -- 開封率(%)
  conv_rate REAL,               -- 転換率(%)
  sales_per_send REAL,          -- 売上/通
  UNIQUE (store_id, date)
);

-- アフィリエイト 商品×日次
CREATE TABLE IF NOT EXISTS affiliate_daily (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL REFERENCES stores(id),
  product_id INTEGER REFERENCES products(id),
  product_code TEXT,
  date TEXT NOT NULL,
  sales INTEGER,
  orders INTEGER,
  commission INTEGER,
  UNIQUE (store_id, product_code, date)
);

-- 価格履歴（月次スナップショット）
CREATE TABLE IF NOT EXISTS price_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL REFERENCES stores(id),
  product_id INTEGER REFERENCES products(id),
  product_code TEXT,
  snapshot_date TEXT NOT NULL,
  price INTEGER,
  UNIQUE (store_id, product_code, snapshot_date)
);

-- クーポン（簡略：期間と全体/限定フラグのみ自動、対象商品は手動入力）
CREATE TABLE IF NOT EXISTS coupons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL REFERENCES stores(id),
  coupon_name TEXT,
  discount_type TEXT,                -- '率' / '額'
  discount_value INTEGER,
  start_at TEXT,
  end_at TEXT,
  target_type TEXT,                  -- 'all' / 'limited'
  acquired_count INTEGER,
  used_count INTEGER,
  source TEXT DEFAULT 'auto'         -- 'auto' / 'manual'
);

-- クーポン対象商品（限定の場合の手動入力）
CREATE TABLE IF NOT EXISTS coupon_products (
  coupon_id INTEGER NOT NULL REFERENCES coupons(id) ON DELETE CASCADE,
  product_code TEXT NOT NULL,
  PRIMARY KEY (coupon_id, product_code)
);

-- 楽天市場イベント（スーパーセール・お買い物マラソン等）
CREATE TABLE IF NOT EXISTS rakuten_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_name TEXT NOT NULL,
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL,
  category TEXT,                     -- 'sale' / 'marathon' / 'point' など
  source TEXT DEFAULT 'auto'
);

-- 店舗目標値（目標対比分析用）
CREATE TABLE IF NOT EXISTS targets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL REFERENCES stores(id),
  year_month TEXT NOT NULL,
  sales_target INTEGER,
  access_target INTEGER,
  cvr_target REAL,
  avg_price_target INTEGER,
  UNIQUE (store_id, year_month)
);

-- インデックス
CREATE INDEX IF NOT EXISTS idx_daily_overall_store_date ON daily_overall(store_id, date);
CREATE INDEX IF NOT EXISTS idx_monthly_product_store_ym ON monthly_product(store_id, year_month);
CREATE INDEX IF NOT EXISTS idx_rpp_daily_store_date ON rpp_daily(store_id, date);
CREATE INDEX IF NOT EXISTS idx_rpp_item_store_period ON rpp_item(store_id, period_start, period_end);
CREATE INDEX IF NOT EXISTS idx_affiliate_daily_store_date ON affiliate_daily(store_id, date);
