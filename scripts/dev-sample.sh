#!/usr/bin/env bash
# サンプル店舗でデモ起動（環境変数で表示店舗を切替できる）
export STORE_DISPLAY_NAME="サンプル商店"
export STORE_FULL_NAME="サンプル商店 楽天市場店"
export STORE_RAKUTEN_CODE="sample-shop"
export SALES_DIAG_DB="sales-diagnosis.db"
npm run dev
