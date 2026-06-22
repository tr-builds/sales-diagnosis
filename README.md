# sales-diagnosis

楽天市場店の売上下落の原因を、アクセス×転換率×客単価×広告(RPP/メルマガ)へ分解して特定する診断ダッシュボード（Next.js 16 + better-sqlite3）。

## デモの動かし方（架空サンプルデータ）
```bash
npm install
npm run seed     # data/sales-diagnosis.db に架空1店舗のサンプルを生成
npm run dev
```
> 同梱データ・DBはすべて架空サンプル。実店舗の売上・顧客・認証情報は含みません（`data/*.db`・`.env`・`.auth/` は .gitignore 済み）。表示店舗は環境変数 `STORE_*` で切替できます。

---

