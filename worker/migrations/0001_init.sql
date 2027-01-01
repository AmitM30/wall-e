-- One row per family. The family code itself is never stored, only its SHA-256.
CREATE TABLE families (
  id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
) WITHOUT ROWID;

CREATE TABLE profiles (
  family_id TEXT NOT NULL,
  id TEXT NOT NULL,
  tag TEXT NOT NULL,
  age INTEGER NOT NULL,
  avatar INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (family_id, id)
) WITHOUT ROWID;

CREATE TABLE stars (
  family_id TEXT NOT NULL,
  child_id TEXT NOT NULL,
  level_key TEXT NOT NULL,
  stars INTEGER NOT NULL,
  PRIMARY KEY (family_id, child_id, level_key)
) WITHOUT ROWID;

CREATE TABLE skills (
  family_id TEXT NOT NULL,
  child_id TEXT NOT NULL,
  skill_id TEXT NOT NULL,
  theta REAL NOT NULL,
  attempts INTEGER NOT NULL,
  last_seen INTEGER NOT NULL,
  next_review INTEGER,
  review_step INTEGER NOT NULL,
  state TEXT NOT NULL,
  recent TEXT NOT NULL,
  PRIMARY KEY (family_id, child_id, skill_id)
) WITHOUT ROWID;

CREATE TABLE attempts (
  family_id TEXT NOT NULL,
  uid TEXT NOT NULL,
  child_id TEXT NOT NULL,
  skill_id TEXT NOT NULL,
  item_key TEXT NOT NULL,
  correct INTEGER NOT NULL,
  first_try INTEGER NOT NULL,
  response_ms INTEGER NOT NULL,
  game_id TEXT NOT NULL,
  ts INTEGER NOT NULL,
  PRIMARY KEY (family_id, uid)
) WITHOUT ROWID;

CREATE INDEX attempts_by_time ON attempts (family_id, ts);
