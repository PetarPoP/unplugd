use anchor_lang::prelude::*;

use crate::{error::UnplugdError, games, matches, state::*};

#[derive(Accounts)]
pub struct AcceptMatch<'info> {
    pub opponent: Signer<'info>,
    #[account(mut, seeds = [ALBUM_SEED, opponent.key().as_ref()], bump = album.bump)]
    pub album: Account<'info, Album>,
    #[account(mut, has_one = opponent @ UnplugdError::NotYourMatch)]
    pub sticker_match: Box<Account<'info, Match>>,
    /// Duel only: the shared challenge, and the opponent's place in it.
    pub duel_challenge: Option<Account<'info, Challenge>>,
    pub duel_participant: Option<Account<'info, Participant>>,
}

/// Takes the challenge: bets as many duplicates, and makes the call (or the throw).
/// `seed` is random bytes from the opponent's device.
pub fn handle_accept_match(ctx: Context<AcceptMatch>, stickers: Vec<u8>, pick: u8, seed: [u8; 32]) -> Result<()> {
    let m = &ctx.accounts.sticker_match;
    require!(m.state == MatchState::Open, UnplugdError::MatchNotOpen);
    require!(stickers.len() == m.challenger_stickers.len(), UnplugdError::InvalidBet);
    require!(games::valid_choice(m.game, pick), UnplugdError::InvalidPick);
    if m.game == MatchGame::Duel {
        let challenge = matches::check_duel(ctx.accounts.duel_challenge.as_ref(), ctx.accounts.duel_participant.as_ref(), m.opponent)?;
        require!(challenge == m.duel_challenge, UnplugdError::InvalidDuel);
    }
    ctx.accounts.album.take_duplicates(&stickers)?;

    let m = &mut ctx.accounts.sticker_match;
    m.opponent_stickers = stickers;
    m.opponent_pick = pick;
    m.opponent_seed = seed;
    m.accepted_at = Clock::get()?.unix_timestamp;
    m.state = MatchState::Accepted;
    Ok(())
}
