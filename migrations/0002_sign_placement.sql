-- 0002_sign_placement.sql: the checks of 6.12 need the bottom height of a sign and whether it is
-- visible to pedestrians. The ER diagram (instructions.md section 12) has no columns for them,
-- so they are added here. Existing rows, if any, get the defaults.
ALTER TABLE sign ADD COLUMN bottom_height_m REAL NOT NULL DEFAULT 0;
ALTER TABLE sign ADD COLUMN visible_to_pedestrians INTEGER NOT NULL DEFAULT 0 CHECK (visible_to_pedestrians IN (0, 1));
