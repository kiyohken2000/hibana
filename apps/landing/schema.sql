-- Hibana の表。D1 は Ember と相乗りなので、表の名前は必ず hibana_ で始める。
-- 適用: wrangler d1 execute ember-stats --remote --file schema.sql（手元は --local）

-- 動作確認と、小さな設定値の置き場所
CREATE TABLE IF NOT EXISTS hibana_meta (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO hibana_meta (key, value) VALUES ('schema_version', '1');
