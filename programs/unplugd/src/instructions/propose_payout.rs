use anchor_lang::prelude::*;

use crate::{error::UnplugdError, state::*};

#[derive(Accounts)]
pub struct ProposePayout<'info> {
    #[account(mut)]
    pub proposer: Signer<'info>,
    #[account(mut)]
    pub pool: Account<'info, Pool>,
    #[account(
        init,
        payer = proposer,
        space = 8 + Payout::INIT_SPACE,
        seeds = [PAYOUT_SEED, pool.key().as_ref(), &pool.payout_count.to_le_bytes()],
        bump,
    )]
    pub payout: Account<'info, Payout>,
    pub system_program: Program<'info, System>,
}

/// Proposes paying `amount` from the pool to the token account `recipient`.
/// The proposer's vote counts right away.
pub fn handle_propose_payout(ctx: Context<ProposePayout>, recipient: Pubkey, amount: u64) -> Result<()> {
    let proposer = ctx.accounts.proposer.key();
    let pool = &mut ctx.accounts.pool;
    require!(pool.is_member(&proposer), UnplugdError::NotPoolMember);
    require!(amount > 0, UnplugdError::InvalidAmount);

    let payout_id = pool.payout_count;
    pool.payout_count = payout_id.checked_add(1).ok_or(UnplugdError::Overflow)?;
    ctx.accounts.payout.set_inner(Payout {
        pool: pool.key(),
        payout_id,
        proposer,
        recipient,
        amount,
        approvals: vec![proposer],
        executed: false,
        bump: ctx.bumps.payout,
    });
    Ok(())
}
