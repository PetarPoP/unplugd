use anchor_lang::prelude::*;

pub const POOL_SEED: &[u8] = b"pool";
pub const POOL_VAULT_SEED: &[u8] = b"pool_vault";
pub const CHALLENGE_SEED: &[u8] = b"challenge";
pub const PARTICIPANT_SEED: &[u8] = b"participant";
pub const STAKE_VAULT_SEED: &[u8] = b"stake_vault";

pub const MAX_NAME_LEN: usize = 40;
pub const MAX_MEMBERS: usize = 16;
/// `Participant::reported_days` is a u64 bitmap, one bit per day.
pub const MAX_DAYS: u16 = 64;
pub const MINUTES_PER_DAY: u16 = 24 * 60;
pub const SECONDS_PER_DAY: i64 = 24 * 60 * 60;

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
    pub collected: u64,
    #[max_len(MAX_MEMBERS)]
    pub members: Vec<Pubkey>,
    pub bump: u8,
    pub vault_bump: u8,
}

impl Pool {
    pub fn is_member(&self, key: &Pubkey) -> bool {
        self.members.contains(key)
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
    pub bump: u8,
}
