# apps/landing

Hibana のサイト（https://hibana.pages.dev ）。トップ、モデル一覧、ダウンロードの案内、ランキングと結果のページ、プライバシーポリシー、利用規約と、アプリが使う API がある。Vite（React）で作り、Cloudflare Pages（プロジェクト `hibana`）に置く。

- `functions/`: Pages Functions。`/api/health` は D1 につながるかを返す。
- `public/models.json`: アプリがダウンロードできるモデルの一覧。`apps/mobile` で `node scripts/build-model-catalog.mjs` を実行すると作り直される。手で直さない。
- D1: Ember の `ember-stats` に相乗りしている。Hibana の表は名前を `hibana_` で始める（`schema.sql`）。

```sh
yarn install
yarn dev                 # Vite の開発サーバー（Functions は動かない）
yarn db:schema:local     # 手元の D1 に schema.sql を流す
yarn build && yarn preview   # Functions と手元の D1 込みで動かす（http://localhost:8788）
yarn deploy              # Cloudflare Pages に出す
```
