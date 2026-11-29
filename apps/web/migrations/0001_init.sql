-- Everything but money (T38). A player is a phone: its Ed25519 device key
-- (base58 address) is the id, so there is no login. Money stays on-chain.

CREATE TABLE players (
  id TEXT PRIMARY KEY,            -- device address
  name TEXT,                      -- nickname, null until set
  wallet TEXT,                    -- linked wallet, for staked challenges only
  created_at INTEGER NOT NULL     -- unix seconds
);

CREATE TABLE challenges (
  id TEXT PRIMARY KEY,            -- random, also the invite code
  creator TEXT NOT NULL REFERENCES players(id),
  goal_label TEXT NOT NULL,       -- what the crew saves for
  team INTEGER NOT NULL,          -- 1 crew, 0 solo
  daily_limit_min INTEGER NOT NULL,
  days INTEGER NOT NULL,
  day_seconds INTEGER NOT NULL,   -- 86400, or a short demo day
  start INTEGER NOT NULL,         -- unix seconds when day 1 starts
  created_at INTEGER NOT NULL
);

CREATE TABLE members (
  challenge_id TEXT NOT NULL REFERENCES challenges(id),
  player_id TEXT NOT NULL REFERENCES players(id),
  joined_at INTEGER NOT NULL,
  PRIMARY KEY (challenge_id, player_id)
);
CREATE INDEX members_by_player ON members(player_id);

-- One row per finished day the phone reported; a missing day counts as over the limit.
CREATE TABLE day_reports (
  challenge_id TEXT NOT NULL REFERENCES challenges(id),
  player_id TEXT NOT NULL REFERENCES players(id),
  day INTEGER NOT NULL,           -- 0-based
  minutes INTEGER NOT NULL,
  reported_at INTEGER NOT NULL,
  PRIMARY KEY (challenge_id, player_id, day)
);
