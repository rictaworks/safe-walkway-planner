-- 0001_init.sql: the D1 schema of the demo edition (instructions.md section 12).
-- Every table except session carries owner_session_id. Every read and write filters by it
-- (instructions.md 11.3). All rows are removed every day at JST 03:00 (11.4 and 14.3).
-- The sample site is not stored here: it is a static JSON file (src/samples/site.json).

CREATE TABLE session (
  id TEXT PRIMARY KEY,
  csrf_token TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL
);

CREATE TABLE settings (
  owner_session_id TEXT PRIMARY KEY REFERENCES session(id),
  values_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE site (
  id TEXT PRIMARY KEY,
  owner_session_id TEXT NOT NULL REFERENCES session(id),
  label TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('planning', 'ready', 'working', 'completed')),
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  open_at_night INTEGER NOT NULL CHECK (open_at_night IN (0, 1)),
  approved_plan_id TEXT
);

CREATE TABLE segment (
  site_id TEXT PRIMARY KEY REFERENCES site(id),
  owner_session_id TEXT NOT NULL REFERENCES session(id),
  length_m REAL NOT NULL,
  sidewalk_width_m REAL NOT NULL,
  curb_step INTEGER NOT NULL CHECK (curb_step IN (0, 1)),
  carriageway_width_m REAL NOT NULL,
  parking_width_m REAL NOT NULL,
  outside_width_m REAL NOT NULL,
  busy INTEGER NOT NULL CHECK (busy IN (0, 1)),
  accessible_expected INTEGER NOT NULL CHECK (accessible_expected IN (0, 1)),
  accessible_reason TEXT NOT NULL
);

CREATE TABLE occupancy (
  id TEXT PRIMARY KEY,
  owner_session_id TEXT NOT NULL REFERENCES session(id),
  site_id TEXT NOT NULL REFERENCES site(id),
  kind TEXT NOT NULL,
  s1 REAL NOT NULL,
  s2 REAL NOT NULL,
  y1 REAL NOT NULL,
  y2 REAL NOT NULL
);

CREATE TABLE overhead (
  site_id TEXT PRIMARY KEY REFERENCES site(id),
  owner_session_id TEXT NOT NULL REFERENCES session(id),
  work_height_max_m REAL NOT NULL,
  facade_deteriorated INTEGER NOT NULL CHECK (facade_deteriorated IN (0, 1)),
  scaffold_headroom_m REAL,
  covered_walkway INTEGER NOT NULL CHECK (covered_walkway IN (0, 1)),
  roof_headroom_m REAL
);

CREATE TABLE shelf_tier (
  id TEXT PRIMARY KEY,
  owner_session_id TEXT NOT NULL REFERENCES session(id),
  site_id TEXT NOT NULL REFERENCES site(id),
  height_m REAL NOT NULL,
  reach_y_m REAL NOT NULL
);

CREATE TABLE detour_condition (
  site_id TEXT PRIMARY KEY REFERENCES site(id),
  owner_session_id TEXT NOT NULL REFERENCES session(id),
  start_crossing_m REAL NOT NULL,
  end_crossing_m REAL NOT NULL,
  crossing_kind TEXT NOT NULL CHECK (crossing_kind IN ('signalized', 'marked', 'none')),
  opposite_width_m REAL NOT NULL,
  step_free INTEGER NOT NULL CHECK (step_free IN (0, 1))
);

CREATE TABLE plan (
  id TEXT PRIMARY KEY,
  owner_session_id TEXT NOT NULL REFERENCES session(id),
  site_id TEXT NOT NULL REFERENCES site(id),
  version INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('draft', 'submitted', 'returned', 'approved', 'superseded')),
  route TEXT CHECK (route IN ('A', 'B', 'D')),
  walkway_width_m REAL,
  reason TEXT,
  return_reason TEXT,
  evaluation_json TEXT,
  criteria_snapshot_json TEXT,
  submitted_at INTEGER,
  decided_at INTEGER
);

CREATE TABLE plan_measure (
  id TEXT PRIMARY KEY,
  owner_session_id TEXT NOT NULL REFERENCES session(id),
  plan_id TEXT NOT NULL REFERENCES plan(id),
  kind TEXT NOT NULL,
  s1 REAL NOT NULL,
  s2 REAL NOT NULL
);

CREATE TABLE sign (
  id TEXT PRIMARY KEY,
  owner_session_id TEXT NOT NULL REFERENCES session(id),
  plan_id TEXT NOT NULL REFERENCES plan(id),
  s REAL NOT NULL,
  y REAL NOT NULL,
  audience TEXT NOT NULL,
  content TEXT NOT NULL
);

CREATE TABLE check_item (
  id TEXT PRIMARY KEY,
  owner_session_id TEXT NOT NULL REFERENCES session(id),
  plan_id TEXT NOT NULL REFERENCES plan(id),
  kind TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'fix_today')),
  sort_order INTEGER NOT NULL
);

CREATE TABLE marker (
  id TEXT PRIMARY KEY,
  owner_session_id TEXT NOT NULL REFERENCES session(id),
  site_id TEXT NOT NULL REFERENCES site(id),
  end_side TEXT NOT NULL CHECK (end_side IN ('start', 'end'))
);

CREATE TABLE inspection (
  id TEXT PRIMARY KEY,
  owner_session_id TEXT NOT NULL REFERENCES session(id),
  site_id TEXT NOT NULL REFERENCES site(id),
  plan_id TEXT NOT NULL REFERENCES plan(id),
  date_jst TEXT NOT NULL,
  min_width_m REAL,
  verdict TEXT NOT NULL CHECK (verdict IN ('ok', 'fix_today', 'stop')),
  recorded_at INTEGER NOT NULL
);

CREATE TABLE inspection_result (
  id TEXT PRIMARY KEY,
  owner_session_id TEXT NOT NULL REFERENCES session(id),
  inspection_id TEXT NOT NULL REFERENCES inspection(id),
  check_item_id TEXT NOT NULL REFERENCES check_item(id),
  result TEXT NOT NULL CHECK (result IN ('good', 'bad'))
);

CREATE TABLE fix (
  id TEXT PRIMARY KEY,
  owner_session_id TEXT NOT NULL REFERENCES session(id),
  inspection_result_id TEXT NOT NULL REFERENCES inspection_result(id),
  fixed_at INTEGER NOT NULL
);
