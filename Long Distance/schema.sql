-- ============================================================
-- Duo — Long Distance Games Platform
-- Run this entire file in the Supabase SQL editor
-- ============================================================

-- Rooms: canonical shared state for a 2-player session
CREATE TABLE IF NOT EXISTS rooms (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  code        TEXT        UNIQUE NOT NULL,
  -- waiting → lobby (both joined) → in_game → finished
  status      TEXT        NOT NULL DEFAULT 'waiting'
                          CHECK (status IN ('waiting','lobby','in_game','finished')),
  game_type   TEXT,                          -- e.g. 'noughts-and-crosses'
  game_state  JSONB       NOT NULL DEFAULT '{}'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Players: presence + per-player flags
CREATE TABLE IF NOT EXISTS players (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id     UUID        NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  name        TEXT        NOT NULL,
  is_host     BOOLEAN     NOT NULL DEFAULT FALSE,
  is_ready    BOOLEAN     NOT NULL DEFAULT FALSE,
  last_seen   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_rooms_code     ON rooms(code);
CREATE INDEX IF NOT EXISTS idx_players_room   ON players(room_id);

-- Auto-update updated_at on rooms
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS rooms_updated_at ON rooms;
CREATE TRIGGER rooms_updated_at
  BEFORE UPDATE ON rooms
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================================
-- Row Level Security (permissive for MVP — tighten later)
-- ============================================================
ALTER TABLE rooms   ENABLE ROW LEVEL SECURITY;
ALTER TABLE players ENABLE ROW LEVEL SECURITY;

-- Allow anonymous users full access (anon key only, fine for MVP)
DROP POLICY IF EXISTS "rooms_all"   ON rooms;
DROP POLICY IF EXISTS "players_all" ON players;

CREATE POLICY "rooms_all"   ON rooms   FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY "players_all" ON players FOR ALL TO anon USING (true) WITH CHECK (true);

-- ============================================================
-- Enable Realtime for both tables
-- ============================================================
ALTER PUBLICATION supabase_realtime ADD TABLE rooms;
ALTER PUBLICATION supabase_realtime ADD TABLE players;

-- ============================================================
-- Optional: cleanup job for stale rooms (run manually or
-- set up pg_cron later)
-- ============================================================
-- DELETE FROM rooms WHERE created_at < NOW() - INTERVAL '24 hours';
