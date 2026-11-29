-- Wiki race length (T53): the sender picks how long the race runs (up to 10
-- minutes). At the start, `deadline` becomes start_at + length_s, never past the
-- end of the duel's day. NULL for races sent before, which run to the end of the day.
ALTER TABLE wiki_races ADD COLUMN length_s INTEGER;
