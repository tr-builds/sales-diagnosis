// DB初期化スクリプト：スキーマを作成し、デフォルトストアを登録する
// STORE_DISPLAY_NAME 環境変数で店舗名を指定（既定: サンプル商店）
import { initSchema, ensureStore } from "../lib/db/init";
import { STORE_DISPLAY_NAME } from "../lib/storeConfig";

initSchema();
const storeId = ensureStore(STORE_DISPLAY_NAME, undefined);
console.log(`DB initialized. Store '${STORE_DISPLAY_NAME}' id=${storeId}`);
