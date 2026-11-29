use anchor_lang::prelude::*;

use crate::{error::UnplugdError, games, matches, state::*};

#[derive(Accounts)]
pub struct ResolveDuel<'info> {
    /// Anyone can resolve a duel once its challenge is over.
    pub caller: Signer<'info>,
    #[account(mut, has_one = duel_challenge @ UnplugdError::InvalidDuel)]
    pub sticker_match: Box<Account<'info, Match>>,
    pub duel_challenge: Account<'info, Challenge>,
    #[account(
        seeds = [PARTICIPANT_SEED, duel_challenge.key().as_ref(), sticker_match.challenger.as_ref()],
        bump = challenger_participant.bump,
    )]
    pub challenger_participant: Account<'info, Participant>,
    #[account(
        seeds = [PARTICIPANT_SEED, duel_challenge.key().as_ref(), sticker_match.opponent.as_ref()],
        bump = opponent_participant.bump,
    )]
    pub opponent_participant: Account<'info, Participant>,
    #[account(mut, seeds = [ALBUM_SEED, sticker_match.challenger.as_ref()], bump = challenger_album.bump)]
    pub challenger_album: Account<'info, Album>,
    #[account(mut, seeds = [ALBUM_SEED, sticker_match.opponent.as_ref()], bump = opponent_album.bump)]
    pub opponent_album: Account<'info, Album>,
}

/// After the challenge (and the oracle's extra day): fewer lost days takes the stickers.
pub fn handle_resolve_duel(ctx: Context<ResolveDuel>) -> Result<()> {
    let challenge = &ctx.accounts.duel_challenge;
    let m = &mut ctx.accounts.sticker_match;
    require!(m.state == MatchState::Accepted && m.game == MatchGame::Duel, UnplugdError::MatchNotAccepted);
    let over = challenge.settle_after().ok_or(UnplugdError::Overflow)?;
    require!(Clock::get()?.unix_timestamp >= over, UnplugdError::DuelNotOver);

    let lost = |p: &Participant| games::lost_days(challenge.days, p.reported_days, p.lost_days);
    let result = games::resolve_duel(lost(&ctx.accounts.challenger_participant), lost(&ctx.accounts.opponent_participant));
    matches::finish(m, &mut ctx.accounts.challenger_album, &mut ctx.accounts.opponent_album, result)
}
