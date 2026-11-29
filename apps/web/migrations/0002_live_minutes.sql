-- Screen time so far in the running day (T43), sent by each phone every few
-- minutes so the crew sees each other live. Display only: the day's result
-- comes from the phone's report after the day ends (day_reports).
CREATE TABLE live_minutes (
  challenge_id TEXT NOT NULL REFERENCES challenges(id),
  player_id TEXT NOT NULL REFERENCES players(id),
  day INTEGER NOT NULL,           -- 0-based day the minutes belong to
  minutes INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,    -- unix seconds, the phone's measurement time
  PRIMARY KEY (challenge_id, player_id, day)
);
