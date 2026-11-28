use anchor_lang::prelude::*;

use crate::{error::UnplugdError, state::*};

#[derive(Accounts)]
pub struct JoinPool<'info> {
    pub member: Signer<'info>,
    #[account(mut)]
    pub pool: Account<'info, Pool>,
}

pub fn handle_join_pool(ctx: Context<JoinPool>) -> Result<()> {
    let member = ctx.accounts.member.key();
    let pool = &mut ctx.accounts.pool;
    require!(!pool.is_member(&member), UnplugdError::AlreadyMember);
    // `members` was allocated for MAX_MEMBERS at init, so pushing up to it fits.
    require!(pool.members.len() < MAX_MEMBERS, UnplugdError::PoolFull);
    pool.members.push(member);
    Ok(())
}
