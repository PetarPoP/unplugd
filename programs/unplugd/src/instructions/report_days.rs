use anchor_lang::prelude::*;

use crate::{error::UnplugdError, instructions::report_day::ReportDay, state::*, transfer};

/// A day with this value in `report_days` was never sent by the phone. It stays
/// unreported, so `claim_refund` charges it.
pub const NO_REPORT: u16 = u16::MAX;

/// Records every day of a finished challenge for one player in one transaction
/// and moves the whole loss in one transfer. Entry `d` of `minutes` is day `d`;
/// `NO_REPORT` and days past the end of the list stay unreported. Days that
/// `report_day` already recorded are skipped.
pub fn handle_report_days(ctx: Context<ReportDay>, minutes: Vec<u16>) -> Result<()> {
    let challenge = &ctx.accounts.challenge;
    require!(challenge.state == ChallengeState::Active, UnplugdError::ChallengeSettled);
    require!(minutes.len() <= usize::from(challenge.days), UnplugdError::TooManyDays);
    let last_day_end = challenge.day_end(challenge.days - 1).ok_or(UnplugdError::Overflow)?;
    require!(Clock::get()?.unix_timestamp >= last_day_end, UnplugdError::DayNotOver);

    let challenge_key = challenge.key();
    let user = ctx.accounts.participant.user;
    let daily_loss = challenge.daily_loss();
    let day_minutes = challenge.day_minutes();
    let limit = challenge.daily_limit_min;
    let participant = &mut ctx.accounts.participant;
    let mut remaining = participant.staked.checked_sub(participant.lost).ok_or(UnplugdError::Overflow)?;
    let mut total_loss: u64 = 0;
    let mut events = Vec::new();

    for (index, &reported) in minutes.iter().enumerate() {
        // `index` is below `days`, at most 64.
        let day = index as u16;
        let bit = 1u64 << day;
        if reported == NO_REPORT || participant.reported_days & bit != 0 {
            continue;
        }
        participant.reported_days |= bit;
        let minutes = reported.min(day_minutes);
        let over_limit = minutes > limit;
        let mut loss = 0;
        if over_limit {
            participant.lost_days |= bit;
            loss = daily_loss.min(remaining);
            remaining -= loss;
            total_loss = total_loss.checked_add(loss).ok_or(UnplugdError::Overflow)?;
        }
        events.push(DayReported { challenge: challenge_key, user, day, minutes, over_limit, loss });
    }
    require!(!events.is_empty(), UnplugdError::NothingToReport);

    if total_loss > 0 {
        let pool_key = ctx.accounts.pool.key();
        let challenge = &ctx.accounts.challenge;
        let challenge_id = challenge.challenge_id.to_le_bytes();
        let seeds: &[&[u8]] = &[CHALLENGE_SEED, pool_key.as_ref(), &challenge_id, &[challenge.bump]];
        transfer::from_vault(
            &ctx.accounts.token_program,
            &ctx.accounts.stake_vault,
            &ctx.accounts.mint,
            ctx.accounts.pool_vault.to_account_info(),
            ctx.accounts.challenge.to_account_info(),
            seeds,
            total_loss,
        )?;
        let participant = &mut ctx.accounts.participant;
        participant.lost = participant.lost.checked_add(total_loss).ok_or(UnplugdError::Overflow)?;
        let pool = &mut ctx.accounts.pool;
        pool.collected = pool.collected.checked_add(total_loss).ok_or(UnplugdError::Overflow)?;
    }

    for event in events {
        emit!(event);
    }
    Ok(())
}
