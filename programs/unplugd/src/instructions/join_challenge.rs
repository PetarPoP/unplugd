use anchor_lang::prelude::*;
use anchor_spl::token_interface::{self, Mint, TokenAccount, TokenInterface, TransferChecked};

use crate::{error::UnplugdError, state::*};

#[derive(Accounts)]
pub struct JoinChallenge<'info> {
    #[account(mut)]
    pub user: Signer<'info>,
    #[account(has_one = mint @ UnplugdError::WrongMint)]
    pub pool: Account<'info, Pool>,
    #[account(mut, has_one = pool)]
    pub challenge: Account<'info, Challenge>,
    pub mint: InterfaceAccount<'info, Mint>,
    #[account(
        mut,
        token::mint = mint,
        token::authority = user,
        token::token_program = token_program,
    )]
    pub user_token: InterfaceAccount<'info, TokenAccount>,
    #[account(
        mut,
        seeds = [STAKE_VAULT_SEED, challenge.key().as_ref()],
        bump = challenge.vault_bump,
    )]
    pub stake_vault: InterfaceAccount<'info, TokenAccount>,
    /// `init` fails if the account exists, which blocks joining twice.
    #[account(
        init,
        payer = user,
        space = 8 + Participant::INIT_SPACE,
        seeds = [PARTICIPANT_SEED, challenge.key().as_ref(), user.key().as_ref()],
        bump,
    )]
    pub participant: Account<'info, Participant>,
    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
    /// Created with the first challenge, with a welcome pack (T34).
    #[account(
        init_if_needed,
        payer = user,
        space = 8 + Album::INIT_SPACE,
        seeds = [ALBUM_SEED, user.key().as_ref()],
        bump,
    )]
    pub album: Box<Account<'info, Album>>,
}

pub fn handle_join_challenge(ctx: Context<JoinChallenge>) -> Result<()> {
    let user = ctx.accounts.user.key();
    require!(ctx.accounts.pool.is_member(&user), UnplugdError::NotPoolMember);
    let challenge = &ctx.accounts.challenge;
    require!(challenge.state == ChallengeState::Active, UnplugdError::JoinClosed);
    let join_until = challenge.join_until().ok_or(UnplugdError::Overflow)?;
    require!(Clock::get()?.unix_timestamp < join_until, UnplugdError::JoinClosed);

    let stake = challenge.stake;
    token_interface::transfer_checked(
        CpiContext::new(
            ctx.accounts.token_program.key(),
            TransferChecked {
                from: ctx.accounts.user_token.to_account_info(),
                mint: ctx.accounts.mint.to_account_info(),
                to: ctx.accounts.stake_vault.to_account_info(),
                authority: ctx.accounts.user.to_account_info(),
            },
        ),
        stake,
        ctx.accounts.mint.decimals,
    )?;

    let challenge = &mut ctx.accounts.challenge;
    challenge.participants = challenge.participants.checked_add(1).ok_or(UnplugdError::Overflow)?;
    challenge.total_staked = challenge.total_staked.checked_add(stake).ok_or(UnplugdError::Overflow)?;

    ctx.accounts.participant.set_inner(Participant {
        challenge: challenge.key(),
        user,
        staked: stake,
        lost: 0,
        reported_days: 0,
        lost_days: 0,
        refunded: false,
        bump: ctx.bumps.participant,
    });
    let album = &mut ctx.accounts.album;
    if album.user == Pubkey::default() {
        album.user = user;
        album.bump = ctx.bumps.album;
        album.add_packs(WELCOME_PACKS)?;
    }
    Ok(())
}
