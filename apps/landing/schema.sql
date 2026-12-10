-- Hibana の表。D1 は Ember と相乗りなので、表の名前は必ず hibana_ で始める。
-- 適用: wrangler d1 execute ember-stats --remote --file schema.sql（手元は --local）

-- 動作確認と、小さな設定値の置き場所
CREATE TABLE IF NOT EXISTS hibana_meta (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO hibana_meta (key, value) VALUES ('schema_version', '1');

-- AI の生成物の通報（Google Play の AI 生成コンテンツのポリシー）。アプリの ⚑ から届く。
-- 端末を見分ける ID や IP は残さない。生成物と入力は通報した人が確認したうえで送ったもの。
CREATE TABLE IF NOT EXISTS hibana_reports (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  screen         TEXT NOT NULL,            -- chat | assistant | translate | vision | speak
  kind           TEXT NOT NULL,            -- text | image | audio
  reason         TEXT NOT NULL,            -- offensive | sexual | dangerous | wrong | other
  comment        TEXT,
  output         TEXT,                     -- 生成された文（絵と声は、作るのに使った文）
  input          TEXT,                     -- ユーザーの入力
  model_id       TEXT,
  model_revision TEXT,
  app_version    TEXT,
  platform       TEXT,
  status         TEXT NOT NULL DEFAULT 'new' -- new | reviewed
);
CREATE INDEX IF NOT EXISTS hibana_reports_created ON hibana_reports (created_at DESC);

UPDATE hibana_meta SET value = '2', updated_at = datetime('now') WHERE key = 'schema_version' AND value = '1';

-- 計測結果の登録（企画書の「結果の登録と比較」）。標準ベンチと決定モデルのベンチの結果だけを受ける。
-- アカウントはない。owner_hash は端末が持つ秘密の sha256 で、本人が自分の結果を消すときだけに使う（外には出さない）。
-- プロンプトや出力の中身は受け取らない。数値と環境だけ。
-- attested: App Attest / Play Integrity で正しいアプリからと確かめたか（まだ確かめていないので 0）。
-- is_device: 0 はシミュレーターやエミュレーター。ランキングには出さない。
CREATE TABLE IF NOT EXISTS hibana_bench_results (
  id               TEXT PRIMARY KEY,         -- 結果ページの URL に使う乱数の ID
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  owner_hash       TEXT NOT NULL,
  kind             TEXT NOT NULL,            -- standard | decision
  bench_version    INTEGER NOT NULL,
  fixture_version  INTEGER,
  started_at       INTEGER,                  -- 端末で測り始めた時刻（ミリ秒）
  model_id         TEXT NOT NULL,
  model_name       TEXT,
  model_quant      TEXT,
  model_sha256     TEXT,
  model_revision   TEXT,
  device           TEXT,                     -- 機種名（OS から）
  device_id        TEXT,                     -- iPhone18,1 など
  os               TEXT,
  ram_bytes        INTEGER,
  is_device        INTEGER NOT NULL,
  runtime          TEXT,
  runtime_version  TEXT,
  app_version      TEXT,
  gpu              INTEGER,
  thermal_start    TEXT,
  charging_start   INTEGER,
  load_ms          INTEGER,
  ttft_ms          INTEGER,                  -- 標準: 短い文の最初のトークンまで
  tg_short         REAL,                     -- 標準: 短い文の生成の速さ（tok/s）
  pp_long          REAL,                     -- 標準: 長い文を読む速さ（tok/s）
  tg_long          REAL,
  sustained_avg    REAL,                     -- 標準: 5 分の平均（tok/s）
  retention        REAL,                     -- 標準: 最後の 1 分 / 最初の 1 分
  items_per_sec    REAL,                     -- 決定: 1 秒あたりの件数
  accuracy         REAL,                     -- 決定: 正解と合った割合（16 件）
  peak_memory      INTEGER,
  attested         INTEGER NOT NULL DEFAULT 0,
  verified         INTEGER NOT NULL DEFAULT 0, -- 運営が確かめた「検証済み」
  json             TEXT NOT NULL             -- 送られた結果そのもの（数値と環境だけ）
);
CREATE INDEX IF NOT EXISTS hibana_bench_model ON hibana_bench_results (kind, model_id, bench_version);
CREATE INDEX IF NOT EXISTS hibana_bench_device ON hibana_bench_results (kind, device_id, bench_version);

UPDATE hibana_meta SET value = '3', updated_at = datetime('now') WHERE key = 'schema_version' AND value = '2';
