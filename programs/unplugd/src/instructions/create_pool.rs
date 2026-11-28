use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::{error::UnplugdError, state::*};

#[derive(Accounts)]
#[instruction(pool_id: u64)]
pub struct CreatePool<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
    #[account(
        init,
        payer = creator,
        space = 8 + Pool::INIT_SPACE,
        seeds = [POOL_SEED, creator.key().as_ref(), &pool_id.to_le_bytes()],
        bump,
    )]
    pub pool: Account<'info, Pool>,
    pub mint: InterfaceAccount<'info, Mint>,
    #[account(
        init,
        payer = creator,
        seeds = [POOL_VAULT_SEED, pool.key().as_ref()],
        bump,
        token::mint = mint,
        token::authority = pool,
        token::token_program = token_program,
    )]
    pub pool_vault: InterfaceAccount<'info, TokenAccount>,
    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}

pub fn handle_create_pool(ctx: Context<CreatePool>, pool_id: u64, name: String, goal: u64) -> Result<()> {
    require!(!name.is_empty() && name.len() <= MAX_NAME_LEN, UnplugdError::InvalidName);
    require!(goal > 0, UnplugdError::InvalidGoal);

    let creator = ctx.accounts.creator.key();
    ctx.accounts.pool.set_inner(Pool {
        creator,
        pool_id,
        mint: ctx.accounts.mint.key(),
        name,
        goal,
        collected: 0,
        paid_out: 0,
        payout_count: 0,
        members: vec![creator],
        bump: ctx.bumps.pool,
        vault_bump: ctx.bumps.pool_vault,
    });
    Ok(())
}
