use anchor_lang::prelude::*;

use crate::{error::UnplugdError, games::Resolution, matches, state::*};

#[derive(Accounts)]
pub struct ClaimMatchTimeout<'info> {
    pub opponent: Signer<'info>,
    #[account(mut, has_one = opponent @ UnplugdError::NotYourMatch)]
    pub sticker_match: Box<Account<'info, Match>>,
    #[account(mut, seeds = [ALBUM_SEED, sticker_match.challenger.as_ref()], bump = challenger_album.bump)]
    pub challenger_album: Account<'info, Album>,
    #[account(mut, seeds = [ALBUM_SEED, opponent.key().as_ref()], bump = opponent_album.bump)]
    pub opponent_album: Account<'info, Album>,
}

/// A challenger who never reveals loses: otherwise they could hide every loss.
pub fn handle_claim_match_timeout(ctx: Context<ClaimMatchTimeout>) -> Result<()> {
    let m = &mut ctx.accounts.sticker_match;
    require!(m.state == MatchState::Accepted && m.game != MatchGame::Duel, UnplugdError::MatchNotAccepted);
    let deadline = m.accepted_at.checked_add(REVEAL_SECONDS).ok_or(UnplugdError::Overflow)?;
    require!(Clock::get()?.unix_timestamp >= deadline, UnplugdError::RevealStillOpen);
    let result = Resolution { opponent_wins: Some(true), outcome: [0; 4] };
    matches::finish(m, &mut ctx.accounts.challenger_album, &mut ctx.accounts.opponent_album, result)
}
