use anchor_lang::prelude::*;

pub const POOL_SEED: &[u8] = b"pool";
pub const POOL_VAULT_SEED: &[u8] = b"pool_vault";
pub const CHALLENGE_SEED: &[u8] = b"challenge";
pub const PARTICIPANT_SEED: &[u8] = b"participant";
pub const STAKE_VAULT_SEED: &[u8] = b"stake_vault";
pub const PAYOUT_SEED: &[u8] = b"payout";

pub const MAX_NAME_LEN: usize = 40;
pub const MAX_MEMBERS: usize = 16;
/// `Participant::reported_days` is a u64 bitmap, one bit per day.
pub const MAX_DAYS: u16 = 64;
pub const MINUTES_PER_DAY: u16 = 24 * 60;
/// The longest day, and the one real challenges use.
pub const SECONDS_PER_DAY: u32 = 24 * 60 * 60;
/// The shortest day (two minutes, so a 1-minute limit can be broken), for demos and tests.
pub const MIN_DAY_SECONDS: u32 = 120;

/// The crew's shared pot. Lost stakes flow into `pool_vault`.
#[account]
#[derive(InitSpace)]
pub struct Pool {
    pub creator: Pubkey,
    pub pool_id: u64,
    /// The token every stake and payout uses (USDC on devnet).
    pub mint: Pubkey,
    /// What the crew saves for, e.g. "Weekend on Hvar".
    #[max_len(MAX_NAME_LEN)]
    pub name: String,
    /// Target amount in base units.
    pub goal: u64,
    /// Everything lost stakes have paid in, ever.
    pub collected: u64,
    /// Everything paid out through approved payouts.
    pub paid_out: u64,
    /// Number of payout proposals so far; the next one uses this as its id.
    pub payout_count: u64,
    #[max_len(MAX_MEMBERS)]
    pub members: Vec<Pubkey>,
    pub bump: u8,
    pub vault_bump: u8,
}

impl Pool {
    pub fn is_member(&self, key: &Pubkey) -> bool {
        self.members.contains(key)
    }

    /// More than half of the members.
    pub fn is_majority(&self, votes: usize) -> bool {
        votes * 2 > self.members.len()
    }
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum Mode {
    Sot,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum ChallengeState {
    Active,
    Settled,
}

#[account]
#[derive(InitSpace)]
pub struct Challenge {
    pub pool: Pubkey,
    pub challenge_id: u64,
    pub mode: Mode,
    pub daily_limit_min: u16,
    /// Stake per player in base units.
    pub stake: u64,
    pub days: u16,
    /// Unix time when day 1 starts.
    pub start: i64,
    /// The key that signs `report_day`.
    pub oracle: Pubkey,
    pub state: ChallengeState,
    pub participants: u16,
    pub total_staked: u64,
    pub bump: u8,
    pub vault_bump: u8,
    /// Length of one day in seconds: 86 400 for real challenges, shorter for
    /// demos. Last, so the offsets the Android app reads stay the same.
    pub day_seconds: u32,
}

impl Challenge {
    /// What a player loses for each day over the limit.
    pub fn daily_loss(&self) -> u64 {
        self.stake / u64::from(self.days)
    }

    /// Unix time when day `day` (0-based) ends.
    pub fn day_end(&self, day: u16) -> Option<i64> {
        let days_done = i64::from(day).checked_add(1)?;
        self.start.checked_add(days_done.checked_mul(i64::from(self.day_seconds))?)
    }

    /// How many minutes one day has: 1440 for real days.
    pub fn day_minutes(&self) -> u16 {
        // day_seconds is at most 86 400, so this fits.
        (self.day_seconds / 60) as u16
    }

    /// Players can join until the end of the first day.
    pub fn join_until(&self) -> Option<i64> {
        self.day_end(0)
    }

    /// Unix time after which nothing more can be reported and `settle` can
    /// run: the oracle gets one more day after the last one.
    pub fn settle_after(&self) -> Option<i64> {
        self.day_end(self.days)
    }
}

#[account]
#[derive(InitSpace)]
pub struct Participant {
    pub challenge: Pubkey,
    pub user: Pubkey,
    pub staked: u64,
    pub lost: u64,
    /// Bit `d` is set once day `d` (0-based) has been reported.
    pub reported_days: u64,
    /// Bit `d` is set when day `d` was over the limit (reported over it, or
    /// never reported, marked at `claim_refund`). Screens build the history from it.
    pub lost_days: u64,
    /// Set by `claim_refund`. The account stays so the history stays readable.
    pub refunded: bool,
    pub bump: u8,
}

/// Emitted by every `report_day`, so the minutes of each day stay readable
/// from the transaction history (the accounts only keep the over / under bits).
#[event]
pub struct DayReported {
    pub challenge: Pubkey,
    pub user: Pubkey,
    pub day: u16,
    pub minutes: u16,
    pub over_limit: bool,
    /// Base units moved to the pool; 0 under the limit.
    pub loss: u64,
}

/// A proposal to pay money out of the pool, e.g. to the organizer of the trip.
#[account]
#[derive(InitSpace)]
pub struct Payout {
    pub pool: Pubkey,
    pub payout_id: u64,
    pub proposer: Pubkey,
    /// Token account that receives the money.
    pub recipient: Pubkey,
    pub amount: u64,
    #[max_len(MAX_MEMBERS)]
    pub approvals: Vec<Pubkey>,
    pub executed: bool,
    pub bump: u8,
}
