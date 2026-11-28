use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::{error::UnplugdError, state::*, transfer};

#[derive(Accounts)]
pub struct ExecutePayout<'info> {
    /// Anyone can execute a payout once a majority approved it.
    pub caller: Signer<'info>,
    #[account(mut, has_one = mint @ UnplugdError::WrongMint)]
    pub pool: Box<Account<'info, Pool>>,
    #[account(
        mut,
        has_one = pool,
        has_one = recipient @ UnplugdError::WrongRecipient,
        seeds = [PAYOUT_SEED, pool.key().as_ref(), &payout.payout_id.to_le_bytes()],
        bump = payout.bump,
    )]
    pub payout: Account<'info, Payout>,
    pub mint: InterfaceAccount<'info, Mint>,
    #[account(mut, token::mint = mint, token::token_program = token_program)]
    pub recipient: Box<InterfaceAccount<'info, TokenAccount>>,
    #[account(mut, seeds = [POOL_VAULT_SEED, pool.key().as_ref()], bump = pool.vault_bump)]
    pub pool_vault: Box<InterfaceAccount<'info, TokenAccount>>,
    pub token_program: Interface<'info, TokenInterface>,
}

pub fn handle_execute_payout(ctx: Context<ExecutePayout>) -> Result<()> {
    let payout = &ctx.accounts.payout;
    require!(!payout.executed, UnplugdError::PayoutExecuted);
    // The majority is counted against today's members, so members who joined after the proposal raise the bar.
    let pool = &ctx.accounts.pool;
    require!(pool.is_majority(payout.approvals.len()), UnplugdError::NotEnoughApprovals);
    let amount = payout.amount;
    require!(ctx.accounts.pool_vault.amount >= amount, UnplugdError::InsufficientPool);

    let creator = pool.creator;
    let pool_id = pool.pool_id.to_le_bytes();
    let seeds: &[&[u8]] = &[POOL_SEED, creator.as_ref(), &pool_id, &[pool.bump]];
    transfer::from_vault(
        &ctx.accounts.token_program,
        &ctx.accounts.pool_vault,
        &ctx.accounts.mint,
        ctx.accounts.recipient.to_account_info(),
        ctx.accounts.pool.to_account_info(),
        seeds,
        amount,
    )?;

    ctx.accounts.payout.executed = true;
    let pool = &mut ctx.accounts.pool;
    pool.paid_out = pool.paid_out.checked_add(amount).ok_or(UnplugdError::Overflow)?;
    Ok(())
}
