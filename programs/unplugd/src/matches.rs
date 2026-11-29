//! Shared steps of the sticker matches (T34).
use anchor_lang::prelude::*;

use crate::{error::UnplugdError, games::Resolution, state::*};

/// Hands the bet to the winner (each side gets its own back on a draw) and closes the match.
pub fn finish(m: &mut Match, challenger: &mut Album, opponent: &mut Album, result: Resolution) -> Result<()> {
    match result.opponent_wins {
        Some(true) => {
            opponent.give(&m.challenger_stickers)?;
            opponent.give(&m.opponent_stickers)?;
            opponent.matches_won = opponent.matches_won.checked_add(1).ok_or(UnplugdError::Overflow)?;
            m.winner = m.opponent;
        }
        Some(false) => {
            challenger.give(&m.challenger_stickers)?;
            challenger.give(&m.opponent_stickers)?;
            challenger.matches_won = challenger.matches_won.checked_add(1).ok_or(UnplugdError::Overflow)?;
            m.winner = m.challenger;
        }
        None => {
            challenger.give(&m.challenger_stickers)?;
            opponent.give(&m.opponent_stickers)?;
        }
    }
    challenger.matches_played = challenger.matches_played.checked_add(1).ok_or(UnplugdError::Overflow)?;
    opponent.matches_played = opponent.matches_played.checked_add(1).ok_or(UnplugdError::Overflow)?;
    m.outcome = result.outcome;
    m.state = MatchState::Done;
    Ok(())
}

/// A duel is staked on a challenge both players are in, before anyone can know who is ahead.
pub fn check_duel(challenge: Option<&Account<Challenge>>, participant: Option<&Account<Participant>>, player: Pubkey) -> Result<Pubkey> {
    let challenge = challenge.ok_or(UnplugdError::InvalidDuel)?;
    let participant = participant.ok_or(UnplugdError::InvalidDuel)?;
    require!(participant.challenge == challenge.key() && participant.user == player, UnplugdError::InvalidDuel);
    require!(challenge.state == ChallengeState::Active, UnplugdError::InvalidDuel);
    let join_until = challenge.join_until().ok_or(UnplugdError::Overflow)?;
    require!(Clock::get()?.unix_timestamp < join_until, UnplugdError::InvalidDuel);
    Ok(challenge.key())
}

pub fn check_bet(stickers: &[u8]) -> Result<()> {
    require!((1..=MAX_MATCH_STICKERS).contains(&stickers.len()), UnplugdError::InvalidBet);
    Ok(())
}
