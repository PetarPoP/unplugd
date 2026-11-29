-- Day reports of staked (on-chain) challenges (T45). The phone's report is
-- kept here; the oracle sends them to the program once, after the last day
-- (`report_days`), so each player costs one transaction and one transfer.
-- The first report of a day wins. No foreign key: `challenges` is free play only.
CREATE TABLE chain_reports (
  challenge TEXT NOT NULL,        -- the on-chain challenge address
  wallet TEXT NOT NULL,           -- the participant's wallet
  day INTEGER NOT NULL,           -- 0-based
  minutes INTEGER NOT NULL,
  device TEXT NOT NULL,           -- the phone that signed the report
  reported_at INTEGER NOT NULL,   -- unix seconds
  PRIMARY KEY (challenge, wallet, day)
);
