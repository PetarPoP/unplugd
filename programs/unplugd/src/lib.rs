pub mod error;
pub mod instructions;
pub mod state;

use anchor_lang::prelude::*;

pub use instructions::*;
pub use state::*;

declare_id!("9ihAc5TyXGFkX4jSXwJ5uCMjxR9MNBJa4TodzrL1Reze");

#[program]
pub mod unplugd {
    use super::*;

    /// Creates a crew pool and its token vault. The creator is the first member.
    pub fn create_pool(ctx: Context<CreatePool>, pool_id: u64, name: String, goal: u64) -> Result<()> {
        instructions::create_pool::handle_create_pool(ctx, pool_id, name, goal)
    }

    pub fn join_pool(ctx: Context<JoinPool>) -> Result<()> {
        instructions::join_pool::handle_join_pool(ctx)
    }

    /// Creates a challenge in a pool. Members only. Players then join with `join_challenge`.
    pub fn create_challenge(ctx: Context<CreateChallenge>, args: CreateChallengeArgs) -> Result<()> {
        instructions::create_challenge::handle_create_challenge(ctx, args)
    }

    /// Pays the stake into the challenge's `stake_vault`.
    pub fn join_challenge(ctx: Context<JoinChallenge>) -> Result<()> {
        instructions::join_challenge::handle_join_challenge(ctx)
    }
}
