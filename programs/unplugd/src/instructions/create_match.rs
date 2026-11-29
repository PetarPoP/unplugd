use anchor_lang::prelude::*;

use crate::{error::UnplugdError, matches, state::*};

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct CreateMatchArgs {
    pub match_id: u64,
    pub game: MatchGame,
    pub opponent: Pubkey,
    /// Sticker ids to bet; each must be a duplicate in the challenger's album.
    pub stickers: Vec<u8>,
    /// sha256(secret || salt); ignored in a duel.
    pub commitment: [u8; 32],
}

#[derive(Accounts)]
#[instruction(args: CreateMatchArgs)]
pub struct CreateMatch<'info> {
    #[account(mut)]
    pub challenger: Signer<'info>,
    #[account(mut, seeds = [ALBUM_SEED, challenger.key().as_ref()], bump = album.bump)]
    pub album: Account<'info, Album>,
    #[account(
        init,
        payer = challenger,
        space = 8 + Match::INIT_SPACE,
        seeds = [MATCH_SEED, challenger.key().as_ref(), &args.match_id.to_le_bytes()],
        bump,
    )]
    pub sticker_match: Box<Account<'info, Match>>,
    /// Duel only: the shared challenge, and the challenger's place in it.
    pub duel_challenge: Option<Account<'info, Challenge>>,
    pub duel_participant: Option<Account<'info, Participant>>,
    pub system_program: Program<'info, System>,
}

/// Challenges a crew member: the bet leaves the album until the match ends.
pub fn handle_create_match(ctx: Context<CreateMatch>, args: CreateMatchArgs) -> Result<()> {
    let challenger = ctx.accounts.challenger.key();
    require!(args.opponent != challenger, UnplugdError::SelfMatch);
    matches::check_bet(&args.stickers)?;
    ctx.accounts.album.take_duplicates(&args.stickers)?;
    let duel_challenge = if args.game == MatchGame::Duel {
        matches::check_duel(ctx.accounts.duel_challenge.as_ref(), ctx.accounts.duel_participant.as_ref(), challenger)?
    } else {
        Pubkey::default()
    };

    ctx.accounts.sticker_match.set_inner(Match {
        challenger,
        opponent: args.opponent,
        match_id: args.match_id,
        game: args.game,
        state: MatchState::Open,
        challenger_stickers: args.stickers,
        opponent_stickers: Vec::new(),
        commitment: args.commitment,
        opponent_pick: 0,
        opponent_seed: [0; 32],
        duel_challenge,
        created_at: Clock::get()?.unix_timestamp,
        accepted_at: 0,
        winner: Pubkey::default(),
        outcome: [0; 4],
        bump: ctx.bumps.sticker_match,
    });
    Ok(())
}
