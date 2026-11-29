use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::{error::UnplugdError, state::*};

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct CreateChallengeArgs {
    pub challenge_id: u64,
    pub daily_limit_min: u16,
    /// Stake per player in base units.
    pub stake: u64,
    pub days: u16,
    /// Unix time when day 1 starts.
    pub start: i64,
    pub oracle: Pubkey,
    /// Length of one day in whole minutes, 120 to 86 400 seconds; real challenges use 86 400.
    pub day_seconds: u32,
}

#[derive(Accounts)]
#[instruction(args: CreateChallengeArgs)]
pub struct CreateChallenge<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
    #[account(has_one = mint @ UnplugdError::WrongMint)]
    pub pool: Account<'info, Pool>,
    pub mint: InterfaceAccount<'info, Mint>,
    #[account(
        init,
        payer = creator,
        space = 8 + Challenge::INIT_SPACE,
        seeds = [CHALLENGE_SEED, pool.key().as_ref(), &args.challenge_id.to_le_bytes()],
        bump,
    )]
    pub challenge: Account<'info, Challenge>,
    #[account(
        init,
        payer = creator,
        seeds = [STAKE_VAULT_SEED, challenge.key().as_ref()],
        bump,
        token::mint = mint,
        token::authority = challenge,
        token::token_program = token_program,
    )]
    pub stake_vault: InterfaceAccount<'info, TokenAccount>,
    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}

pub fn handle_create_challenge(ctx: Context<CreateChallenge>, args: CreateChallengeArgs) -> Result<()> {
    require!(ctx.accounts.pool.is_member(&ctx.accounts.creator.key()), UnplugdError::NotPoolMember);
    require!(
        (1..=MINUTES_PER_DAY).contains(&args.daily_limit_min),
        UnplugdError::InvalidDailyLimit
    );
    require!((1..=MAX_DAYS).contains(&args.days), UnplugdError::InvalidDays);
    // Free play (stake 0) is allowed; a real stake must be at least one base unit per day.
    require!(args.stake == 0 || args.stake >= u64::from(args.days), UnplugdError::StakeTooSmall);
    require!(args.start >= Clock::get()?.unix_timestamp, UnplugdError::StartInPast);
    // Whole minutes, because report_day caps the minutes at the day's length.
    require!(
        (MIN_DAY_SECONDS..=SECONDS_PER_DAY).contains(&args.day_seconds) && args.day_seconds % 60 == 0,
        UnplugdError::InvalidDayLength
    );
    // Real days allow the full 1..=1440 above; a short day needs a limit it can go over.
    let day_minutes = (args.day_seconds / 60) as u16;
    require!(
        args.day_seconds == SECONDS_PER_DAY || args.daily_limit_min < day_minutes,
        UnplugdError::LimitLongerThanDay
    );

    ctx.accounts.challenge.set_inner(Challenge {
        pool: ctx.accounts.pool.key(),
        challenge_id: args.challenge_id,
        mode: Mode::Sot,
        daily_limit_min: args.daily_limit_min,
        stake: args.stake,
        days: args.days,
        start: args.start,
        oracle: args.oracle,
        state: ChallengeState::Active,
        participants: 0,
        total_staked: 0,
        bump: ctx.bumps.challenge,
        vault_bump: ctx.bumps.stake_vault,
        day_seconds: args.day_seconds,
    });
    Ok(())
}
