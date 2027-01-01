-- The older player this one turned out to be the same child as. NULL for everyone else.
ALTER TABLE profiles ADD COLUMN merged_into TEXT;

-- Finds the attempts of a joined player without reading the family's whole history at every sync.
CREATE INDEX attempts_by_child ON attempts (family_id, child_id);

-- Families whose online copy a parent deleted. Nothing else is kept about them. Without
-- this mark, a device that still has the code would quietly upload everything again.
CREATE TABLE deleted_families (
  id TEXT PRIMARY KEY,
  deleted_at INTEGER NOT NULL
) WITHOUT ROWID;
