use anchor_lang::prelude::*;

use crate::{error::UnplugdError, games, matches, state::*};

#[derive(Accounts)]
pub struct RevealMatch<'info> {
    pub challenger: Signer<'info>,
    #[account(mut, has_one = challenger @ UnplugdError::NotYourMatch)]
    pub sticker_match: Box<Account<'info, Match>>,
    #[account(mut, seeds = [ALBUM_SEED, challenger.key().as_ref()], bump = challenger_album.bump)]
    pub challenger_album: Account<'info, Album>,
    #[account(mut, seeds = [ALBUM_SEED, sticker_match.opponent.as_ref()], bump = opponent_album.bump)]
    pub opponent_album: Account<'info, Album>,
}

/// Opens the challenger's hand: the secret and salt behind the commitment decide the match.
pub fn handle_reveal_match(ctx: Context<RevealMatch>, secret: u8, salt: [u8; 32]) -> Result<()> {
    let m = &mut ctx.accounts.sticker_match;
    require!(m.state == MatchState::Accepted && m.game != MatchGame::Duel, UnplugdError::MatchNotAccepted);
    require!(games::commitment(secret, &salt) == m.commitment, UnplugdError::BadReveal);
    require!(games::valid_choice(m.game, secret), UnplugdError::BadReveal);

    let result = games::resolve(m.game, secret, &salt, m.opponent_pick, &m.opponent_seed);
    matches::finish(m, &mut ctx.accounts.challenger_album, &mut ctx.accounts.opponent_album, result)
}
