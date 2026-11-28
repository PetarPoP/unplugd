use anchor_lang::prelude::*;

use crate::{error::UnplugdError, state::*};

#[derive(Accounts)]
pub struct Settle<'info> {
    /// Anyone can settle once the challenge is over.
    pub caller: Signer<'info>,
    #[account(mut)]
    pub challenge: Account<'info, Challenge>,
}

/// Closes reporting after the last day plus the grace period, so players can claim refunds.
pub fn handle_settle(ctx: Context<Settle>) -> Result<()> {
    let challenge = &mut ctx.accounts.challenge;
    require!(challenge.state == ChallengeState::Active, UnplugdError::ChallengeSettled);
    let settle_after = challenge.settle_after().ok_or(UnplugdError::Overflow)?;
    require!(Clock::get()?.unix_timestamp >= settle_after, UnplugdError::ChallengeNotOver);
    challenge.state = ChallengeState::Settled;
    Ok(())
}
