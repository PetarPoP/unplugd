use anchor_lang::prelude::*;

use crate::{error::UnplugdError, state::*};

#[derive(Accounts)]
pub struct CancelMatch<'info> {
    #[account(mut)]
    pub challenger: Signer<'info>,
    #[account(mut, seeds = [ALBUM_SEED, challenger.key().as_ref()], bump = album.bump)]
    pub album: Account<'info, Album>,
    #[account(mut, has_one = challenger @ UnplugdError::NotYourMatch, close = challenger)]
    pub sticker_match: Box<Account<'info, Match>>,
}

/// Takes back a challenge nobody accepted; the stickers return to the album.
pub fn handle_cancel_match(ctx: Context<CancelMatch>) -> Result<()> {
    let m = &ctx.accounts.sticker_match;
    require!(m.state == MatchState::Open, UnplugdError::MatchNotOpen);
    ctx.accounts.album.give(&m.challenger_stickers)
}
