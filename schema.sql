-- ウェルビーイング診断帳 D1 schema
-- 適用: npx wrangler d1 execute wellbeing-db --remote --file=./schema.sql

-- 項目ごとのスコア。ニックネームなど、本人が分かる情報は持たない
CREATE TABLE IF NOT EXISTS scores (
  id    TEXT PRIMARY KEY,        -- ランダムな番号
  day   TEXT NOT NULL,           -- 受け取った日（日本時間 YYYY-MM-DD）。時刻は保存しない
  hapi  REAL,                    -- 各項目の平均 1〜5。送らなかった項目は NULL
  waku  REAL,
  poka  REAL,
  suku  REAL,
  yuru  REAL
) WITHOUT ROWID;                 -- 届いた順番を残さない
CREATE INDEX IF NOT EXISTS idx_scores_day ON scores(day);

-- 本人が選んで送ったニックネーム・自由記述。scores とは結び付けない
CREATE TABLE IF NOT EXISTS voices (
  id        TEXT PRIMARY KEY,    -- scores とは別のランダムな番号
  day       TEXT NOT NULL,
  nickname  TEXT NOT NULL DEFAULT '',
  happy     TEXT NOT NULL DEFAULT '',
  place     TEXT NOT NULL DEFAULT ''
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_voices_day ON voices(day);

-- 管理画面のログイン失敗回数（総当たり対策）
CREATE TABLE IF NOT EXISTS login_attempts (
  ip_hash       TEXT PRIMARY KEY,
  count         INTEGER NOT NULL,
  window_start  INTEGER NOT NULL
);
