-- Daily 1v1 duels (T44). A duel belongs to a challenge day (0-based); one duel
-- per pair per day, whoever sent it, and a declined one still counts.
CREATE TABLE duels (
  id TEXT PRIMARY KEY,            -- random
  challenge_id TEXT NOT NULL REFERENCES challenges(id),
  day INTEGER NOT NULL,           -- 0-based day the duel was sent on
  from_player TEXT NOT NULL REFERENCES players(id),
  to_player TEXT NOT NULL REFERENCES players(id),
  pair_key TEXT NOT NULL,         -- both ids sorted and joined, so direction does not matter
  game TEXT NOT NULL,             -- 'sot' (screen time); more games join later (T47)
  status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'accepted' | 'declined'
  result TEXT,                    -- JSON GameResult, set once
  created_at INTEGER NOT NULL,
  answered_at INTEGER,
  UNIQUE (challenge_id, day, pair_key)
);
CREATE INDEX duels_by_challenge ON duels(challenge_id);
