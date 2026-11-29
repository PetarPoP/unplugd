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

// ---- Sličice: the sticker album (T34). Stickers are never money. ----

pub const ALBUM_SEED: &[u8] = b"album";
pub const MATCH_SEED: &[u8] = b"match";

/// Stickers in the album: ids 0..24 common, 24..33 rare, 33..36 shiny.
pub const STICKER_COUNT: usize = 36;
pub const COMMON_STICKERS: u8 = 24;
pub const RARE_STICKERS: u8 = 9;
pub const SHINY_STICKERS: u8 = 3;
pub const STICKERS_PER_PACK: usize = 4;
/// The pack every new player gets with their album.
pub const WELCOME_PACKS: u16 = 1;
/// Extra packs at `claim_refund` for a challenge without a single lost day.
pub const PERFECT_RUN_PACKS: u16 = 2;
/// Most stickers one side can bet in a match.
pub const MAX_MATCH_STICKERS: usize = 5;
/// How long the challenger has to reveal after the opponent accepts; then the opponent wins.
pub const REVEAL_SECONDS: i64 = SECONDS_PER_DAY as i64;

/// One player's stickers. Earned by staying under the limit, won and lost in matches.
#[account]
#[derive(InitSpace)]
pub struct Album {
    pub user: Pubkey,
    /// Unopened packs.
    pub packs: u16,
    pub packs_opened: u32,
    /// How many of each sticker the player owns.
    pub counts: [u16; STICKER_COUNT],
    /// The stickers of the last opened pack, for the reveal on screen.
    pub last_pack: [u8; STICKERS_PER_PACK],
    pub matches_won: u32,
    pub matches_played: u32,
    pub bump: u8,
}

impl Album {
    /// Takes stickers out of the album for a bet. Only duplicates: the player
    /// always keeps at least one of each sticker.
    pub fn take_duplicates(&mut self, stickers: &[u8]) -> Result<()> {
        for &id in stickers {
            let count = self.counts.get_mut(usize::from(id)).ok_or(crate::error::UnplugdError::InvalidSticker)?;
            require!(*count >= 2, crate::error::UnplugdError::NotADuplicate);
            *count -= 1;
        }
        Ok(())
    }

    pub fn give(&mut self, stickers: &[u8]) -> Result<()> {
        for &id in stickers {
            let count = self.counts.get_mut(usize::from(id)).ok_or(crate::error::UnplugdError::InvalidSticker)?;
            *count = count.checked_add(1).ok_or(crate::error::UnplugdError::Overflow)?;
        }
        Ok(())
    }

    pub fn add_packs(&mut self, packs: u16) -> Result<()> {
        self.packs = self.packs.checked_add(packs).ok_or(crate::error::UnplugdError::Overflow)?;
        Ok(())
    }
}

/// The schoolyard games, played with duplicates.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum MatchGame {
    /// Two stickers are flipped; the opponent calls "same" (0) or "mixed" (1).
    SarenoJednako,
    /// The challenger hides an even (0) or odd (1) stack; the opponent guesses.
    PoleCijele,
    /// Both throw at a wall at a hidden distance with a power of 1..=100; closer wins.
    Bliza,
    /// Whoever loses fewer days in a shared challenge wins.
    Duel,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum MatchState {
    /// Waiting for the opponent.
    Open,
    /// Waiting for the challenger's reveal (or the duel's end).
    Accepted,
    Done,
}

/// A bet of duplicates between two players. The winner takes all; a draw gives each their own back.
#[account]
#[derive(InitSpace)]
pub struct Match {
    pub challenger: Pubkey,
    pub opponent: Pubkey,
    pub match_id: u64,
    pub game: MatchGame,
    pub state: MatchState,
    #[max_len(MAX_MATCH_STICKERS)]
    pub challenger_stickers: Vec<u8>,
    #[max_len(MAX_MATCH_STICKERS)]
    pub opponent_stickers: Vec<u8>,
    /// sha256(secret || salt) from the challenger; unused in a duel.
    pub commitment: [u8; 32],
    /// The opponent's call, guess or throw.
    pub opponent_pick: u8,
    /// The opponent's random bytes; with the challenger's salt they make the
    /// randomness, so neither side can see the result before both committed.
    pub opponent_seed: [u8; 32],
    /// The shared challenge of a duel; default otherwise.
    pub duel_challenge: Pubkey,
    pub created_at: i64,
    pub accepted_at: i64,
    /// Pubkey::default() for a draw or until done.
    pub winner: Pubkey,
    /// What happened, for the screen: see `games::resolve`.
    pub outcome: [u8; 4],
    pub bump: u8,
}
