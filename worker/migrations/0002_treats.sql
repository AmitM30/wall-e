-- One row per family: all its treats as one JSON object, because the newest write wins whole.
CREATE TABLE treats (
  family_id TEXT PRIMARY KEY,
  treats TEXT NOT NULL,
  updated_at INTEGER NOT NULL
) WITHOUT ROWID;
