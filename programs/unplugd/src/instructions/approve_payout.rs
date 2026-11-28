use anchor_lang::prelude::*;

use crate::{error::UnplugdError, state::*};

#[derive(Accounts)]
pub struct ApprovePayout<'info> {
    pub member: Signer<'info>,
    pub pool: Account<'info, Pool>,
    #[account(
        mut,
        has_one = pool,
        seeds = [PAYOUT_SEED, pool.key().as_ref(), &payout.payout_id.to_le_bytes()],
        bump = payout.bump,
    )]
    pub payout: Account<'info, Payout>,
}

pub fn handle_approve_payout(ctx: Context<ApprovePayout>) -> Result<()> {
    let member = ctx.accounts.member.key();
    require!(ctx.accounts.pool.is_member(&member), UnplugdError::NotPoolMember);
    let payout = &mut ctx.accounts.payout;
    require!(!payout.executed, UnplugdError::PayoutExecuted);
    require!(!payout.approvals.contains(&member), UnplugdError::AlreadyApproved);
    // Only members can approve, and there are at most MAX_MEMBERS, so this fits the allocated space.
    payout.approvals.push(member);
    Ok(())
}
