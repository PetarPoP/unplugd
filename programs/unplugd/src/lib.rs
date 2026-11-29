pub mod error;
pub mod instructions;
pub mod state;
mod transfer;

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

    /// Oracle only: one player's screen time for one finished day (0-based).
    pub fn report_day(ctx: Context<ReportDay>, day: u16, minutes: u16) -> Result<()> {
        instructions::report_day::handle_report_day(ctx, day, minutes)
    }

    /// Oracle only: every day of one player in one transaction, after the last
    /// day ends. Entry `d` is day `d`'s minutes; `u16::MAX` means not reported.
    pub fn report_days(ctx: Context<ReportDay>, minutes: Vec<u16>) -> Result<()> {
        instructions::report_days::handle_report_days(ctx, minutes)
    }

    /// Anyone, after the last day and the grace period.
    pub fn settle(ctx: Context<Settle>) -> Result<()> {
        instructions::settle::handle_settle(ctx)
    }

    /// The player takes back what is left of the stake, after `settle`.
    pub fn claim_refund(ctx: Context<ClaimRefund>) -> Result<()> {
        instructions::claim_refund::handle_claim_refund(ctx)
    }

    pub fn propose_payout(ctx: Context<ProposePayout>, recipient: Pubkey, amount: u64) -> Result<()> {
        instructions::propose_payout::handle_propose_payout(ctx, recipient, amount)
    }

    pub fn approve_payout(ctx: Context<ApprovePayout>) -> Result<()> {
        instructions::approve_payout::handle_approve_payout(ctx)
    }

    /// Anyone, once more than half of the members approved.
    pub fn execute_payout(ctx: Context<ExecutePayout>) -> Result<()> {
        instructions::execute_payout::handle_execute_payout(ctx)
    }
}
