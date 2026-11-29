use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::{error::UnplugdError, state::*, transfer};

#[derive(Accounts)]
pub struct ClaimRefund<'info> {
    #[account(mut)]
    pub user: Signer<'info>,
    #[account(mut, has_one = mint @ UnplugdError::WrongMint)]
    pub pool: Box<Account<'info, Pool>>,
    #[account(has_one = pool)]
    pub challenge: Account<'info, Challenge>,
    #[account(
        mut,
        seeds = [PARTICIPANT_SEED, challenge.key().as_ref(), user.key().as_ref()],
        bump = participant.bump,
    )]
    pub participant: Account<'info, Participant>,
    pub mint: InterfaceAccount<'info, Mint>,
    #[account(mut, token::mint = mint, token::token_program = token_program)]
    pub user_token: Box<InterfaceAccount<'info, TokenAccount>>,
    #[account(mut, seeds = [STAKE_VAULT_SEED, challenge.key().as_ref()], bump = challenge.vault_bump)]
    pub stake_vault: Box<InterfaceAccount<'info, TokenAccount>>,
    #[account(mut, seeds = [POOL_VAULT_SEED, pool.key().as_ref()], bump = pool.vault_bump)]
    pub pool_vault: Box<InterfaceAccount<'info, TokenAccount>>,
    pub token_program: Interface<'info, TokenInterface>,
    /// Bonus packs for a challenge without a lost day (T34).
    #[account(mut, seeds = [ALBUM_SEED, participant.user.as_ref()], bump = album.bump)]
    pub album: Box<Account<'info, Album>>,
}

/// Pays the player what is left of the stake. Days the oracle never reported
/// count as over the limit, so turning off screen time tracking does not pay.
pub fn handle_claim_refund(ctx: Context<ClaimRefund>) -> Result<()> {
    let challenge = &ctx.accounts.challenge;
    require!(challenge.state == ChallengeState::Settled, UnplugdError::ChallengeNotSettled);

    let participant = &ctx.accounts.participant;
    require!(!participant.refunded, UnplugdError::AlreadyRefunded);
    let remaining = participant.staked.checked_sub(participant.lost).ok_or(UnplugdError::Overflow)?;
    // `days` is 1..=64, so this keeps exactly the low `days` bits.
    let all_days = u64::MAX >> (64 - u32::from(challenge.days));
    let unreported_days = all_days & !participant.reported_days;
    let penalty = u64::from(unreported_days.count_ones())
        .checked_mul(challenge.daily_loss())
        .ok_or(UnplugdError::Overflow)?
        .min(remaining);
    let refund = remaining - penalty;

    let pool_key = ctx.accounts.pool.key();
    let challenge_id = challenge.challenge_id.to_le_bytes();
    let seeds: &[&[u8]] = &[CHALLENGE_SEED, pool_key.as_ref(), &challenge_id, &[challenge.bump]];
    let authority = ctx.accounts.challenge.to_account_info();
    if penalty > 0 {
        transfer::from_vault(
            &ctx.accounts.token_program,
            &ctx.accounts.stake_vault,
            &ctx.accounts.mint,
            ctx.accounts.pool_vault.to_account_info(),
            authority.clone(),
            seeds,
            penalty,
        )?;
        let pool = &mut ctx.accounts.pool;
        pool.collected = pool.collected.checked_add(penalty).ok_or(UnplugdError::Overflow)?;
    }
    if refund > 0 {
        transfer::from_vault(
            &ctx.accounts.token_program,
            &ctx.accounts.stake_vault,
            &ctx.accounts.mint,
            ctx.accounts.user_token.to_account_info(),
            authority,
            seeds,
            refund,
        )?;
    }

    let participant = &mut ctx.accounts.participant;
    participant.lost = participant.lost.checked_add(penalty).ok_or(UnplugdError::Overflow)?;
    participant.lost_days |= unreported_days;
    participant.refunded = true;
    if participant.lost_days == 0 {
        ctx.accounts.album.add_packs(PERFECT_RUN_PACKS)?;
    }
    Ok(())
}
