-- Wiki race (T47): a 1v1 duel game. One race per duel, one runner per player.
CREATE TABLE wiki_races (
  duel_id TEXT PRIMARY KEY REFERENCES duels(id),
  lang TEXT NOT NULL,             -- 'en' | 'hr'
  start_title TEXT NOT NULL,
  target_title TEXT NOT NULL,
  start_at INTEGER,               -- set when both are ready, a few seconds ahead
  deadline INTEGER NOT NULL       -- the end of the duel's day
);

CREATE TABLE wiki_runners (
  duel_id TEXT NOT NULL REFERENCES wiki_races(duel_id),
  player_id TEXT NOT NULL REFERENCES players(id),
  ready_at INTEGER,
  path TEXT NOT NULL,             -- JSON array of titles, start first
  finished_at INTEGER,
  hidden INTEGER NOT NULL DEFAULT 0, -- times the page was hidden during the race
  PRIMARY KEY (duel_id, player_id)
);
