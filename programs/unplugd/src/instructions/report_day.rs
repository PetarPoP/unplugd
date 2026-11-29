use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::{error::UnplugdError, state::*, transfer};

#[derive(Accounts)]
pub struct ReportDay<'info> {
    pub oracle: Signer<'info>,
    #[account(mut, has_one = mint @ UnplugdError::WrongMint)]
    pub pool: Box<Account<'info, Pool>>,
    #[account(mut, has_one = pool, has_one = oracle @ UnplugdError::NotOracle)]
    pub challenge: Account<'info, Challenge>,
    #[account(
        mut,
        seeds = [PARTICIPANT_SEED, challenge.key().as_ref(), participant.user.as_ref()],
        bump = participant.bump,
        has_one = challenge,
    )]
    pub participant: Account<'info, Participant>,
    pub mint: InterfaceAccount<'info, Mint>,
    #[account(mut, seeds = [STAKE_VAULT_SEED, challenge.key().as_ref()], bump = challenge.vault_bump)]
    pub stake_vault: Box<InterfaceAccount<'info, TokenAccount>>,
    #[account(mut, seeds = [POOL_VAULT_SEED, pool.key().as_ref()], bump = pool.vault_bump)]
    pub pool_vault: Box<InterfaceAccount<'info, TokenAccount>>,
    pub token_program: Interface<'info, TokenInterface>,
    /// Earns a pack for a day under the limit (T34).
    #[account(mut, seeds = [ALBUM_SEED, participant.user.as_ref()], bump = album.bump)]
    pub album: Box<Account<'info, Album>>,
}

/// Records the screen time of `day` (0-based) for one player. Over the limit,
/// the daily loss moves from the stake vault to the pool vault.
pub fn handle_report_day(ctx: Context<ReportDay>, day: u16, minutes: u16) -> Result<()> {
    let challenge = &ctx.accounts.challenge;
    require!(challenge.state == ChallengeState::Active, UnplugdError::ChallengeSettled);
    require!(day < challenge.days, UnplugdError::DayOutOfRange);
    let day_end = challenge.day_end(day).ok_or(UnplugdError::Overflow)?;
    require!(Clock::get()?.unix_timestamp >= day_end, UnplugdError::DayNotOver);
    let bit = 1u64 << day;
    require!(ctx.accounts.participant.reported_days & bit == 0, UnplugdError::DayAlreadyReported);
    ctx.accounts.participant.reported_days |= bit;

    // A day has no more minutes than its length (short demo days are minutes long).
    let minutes = minutes.min(challenge.day_minutes());
    let over_limit = minutes > challenge.daily_limit_min;
    let mut loss = 0;
    if over_limit {
        ctx.accounts.participant.lost_days |= bit;
        let participant = &ctx.accounts.participant;
        let remaining = participant.staked.checked_sub(participant.lost).ok_or(UnplugdError::Overflow)?;
        loss = challenge.daily_loss().min(remaining);
    } else {
        // Staying off the phone is how you collect stickers.
        ctx.accounts.album.add_packs(1)?;
    }

    if loss > 0 {
        let pool_key = ctx.accounts.pool.key();
        let challenge_id = challenge.challenge_id.to_le_bytes();
        let seeds: &[&[u8]] = &[CHALLENGE_SEED, pool_key.as_ref(), &challenge_id, &[challenge.bump]];
        transfer::from_vault(
            &ctx.accounts.token_program,
            &ctx.accounts.stake_vault,
            &ctx.accounts.mint,
            ctx.accounts.pool_vault.to_account_info(),
            ctx.accounts.challenge.to_account_info(),
            seeds,
            loss,
        )?;
        let participant = &mut ctx.accounts.participant;
        participant.lost = participant.lost.checked_add(loss).ok_or(UnplugdError::Overflow)?;
        let pool = &mut ctx.accounts.pool;
        pool.collected = pool.collected.checked_add(loss).ok_or(UnplugdError::Overflow)?;
    }

    emit!(DayReported {
        challenge: ctx.accounts.challenge.key(),
        user: ctx.accounts.participant.user,
        day,
        minutes,
        over_limit,
        loss,
    });
    Ok(())
}
