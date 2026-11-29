//! Pure rules of the sticker layer (T34): what a pack holds and who wins a match.
use solana_sha256_hasher::hashv;

use crate::state::*;

/// Chance out of 100 for a common and a rare sticker; the rest is shiny.
const COMMON_ODDS: u16 = 78;
const RARE_ODDS: u16 = 19;
/// Bliža: the wall stands this far away, plus up to `WALL_SPREAD`.
const WALL_MIN: u8 = 40;
const WALL_SPREAD: u8 = 51;
/// Bliža: a throw lands up to this far from its power, either way.
const WOBBLE: u8 = 5;

pub const SAME: u8 = 0;
pub const EVEN: u8 = 0;
pub const ODD: u8 = 1;
pub const MAX_POWER: u8 = 100;

/// The stickers of one pack, from 32 random bytes.
pub fn draw_pack(seed: &[u8; 32]) -> [u8; STICKERS_PER_PACK] {
    let mut pack = [0u8; STICKERS_PER_PACK];
    for (i, sticker) in pack.iter_mut().enumerate() {
        let roll = u16::from_le_bytes([seed[i * 4], seed[i * 4 + 1]]) % 100;
        let pick = u16::from_le_bytes([seed[i * 4 + 2], seed[i * 4 + 3]]);
        // Each `% n` is below 256, so the casts keep the value.
        *sticker = if roll < COMMON_ODDS {
            (pick % u16::from(COMMON_STICKERS)) as u8
        } else if roll < COMMON_ODDS + RARE_ODDS {
            COMMON_STICKERS + (pick % u16::from(RARE_STICKERS)) as u8
        } else {
            COMMON_STICKERS + RARE_STICKERS + (pick % u16::from(SHINY_STICKERS)) as u8
        };
    }
    pack
}

/// What the challenger commits to: sha256(secret || salt).
pub fn commitment(secret: u8, salt: &[u8; 32]) -> [u8; 32] {
    hashv(&[&[secret], salt]).to_bytes()
}

/// Whether a pick (opponent) or a secret (challenger) is allowed in this game.
pub fn valid_choice(game: MatchGame, value: u8) -> bool {
    match game {
        MatchGame::SarenoJednako | MatchGame::PoleCijele => value <= 1,
        MatchGame::Bliza => (1..=MAX_POWER).contains(&value),
        MatchGame::Duel => value == 0,
    }
}

pub struct Resolution {
    /// Some(true): the opponent wins, Some(false): the challenger wins, None: a draw.
    pub opponent_wins: Option<bool>,
    /// For the screen. Šareno-jednako: the two flips (0 = picture up).
    /// Pole-cijele: the stack size and the challenger's parity. Bliža: the
    /// wall, then where the challenger's and the opponent's stickers landed.
    pub outcome: [u8; 4],
}

/// Who wins a revealed match. The randomness comes from the challenger's salt
/// (committed first) and the opponent's seed (sent before the reveal).
pub fn resolve(game: MatchGame, secret: u8, salt: &[u8; 32], pick: u8, opponent_seed: &[u8; 32]) -> Resolution {
    let random = hashv(&[salt, opponent_seed]).to_bytes();
    match game {
        MatchGame::SarenoJednako => {
            let (a, b) = (random[0] & 1, random[1] & 1);
            let same = a == b;
            Resolution { opponent_wins: Some((pick == SAME) == same), outcome: [a, b, 0, 0] }
        }
        MatchGame::PoleCijele => {
            // 2, 4 or 6 stickers, plus one if the challenger hid an odd stack.
            let stack = 2 + 2 * (random[0] % 3) + secret;
            Resolution { opponent_wins: Some(pick == secret), outcome: [stack, secret, 0, 0] }
        }
        MatchGame::Bliza => {
            let wall = WALL_MIN + random[0] % WALL_SPREAD;
            let mine = landing(secret, random[1]);
            let theirs = landing(pick, random[2]);
            let (gap_mine, gap_theirs) = (mine.abs_diff(wall), theirs.abs_diff(wall));
            let opponent_wins = (gap_mine != gap_theirs).then_some(gap_theirs < gap_mine);
            Resolution { opponent_wins, outcome: [wall, mine, theirs, 0] }
        }
        MatchGame::Duel => Resolution { opponent_wins: None, outcome: [0; 4] },
    }
}

/// Where a throw lands: its power, give or take the wobble.
fn landing(power: u8, wobble: u8) -> u8 {
    (power + wobble % (2 * WOBBLE + 1)).saturating_sub(WOBBLE)
}

/// Days a player lost in a finished challenge: reported over the limit, or never reported.
pub fn lost_days(days: u16, reported: u64, lost: u64) -> u8 {
    let all = u64::MAX >> (64 - u32::from(days));
    // At most 64, so it fits.
    ((lost | (all & !reported)) & all).count_ones() as u8
}

/// A duel goes to whoever lost fewer days.
pub fn resolve_duel(challenger_lost: u8, opponent_lost: u8) -> Resolution {
    let opponent_wins = (challenger_lost != opponent_lost).then_some(opponent_lost < challenger_lost);
    Resolution { opponent_wins, outcome: [challenger_lost, opponent_lost, 0, 0] }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn packs_follow_the_odds() {
        let mut counts = [0u32; 3];
        for i in 0..2000u32 {
            let seed = hashv(&[&i.to_le_bytes()]).to_bytes();
            for sticker in draw_pack(&seed) {
                assert!(usize::from(sticker) < STICKER_COUNT);
                let tier = if sticker < COMMON_STICKERS { 0 } else if sticker < COMMON_STICKERS + RARE_STICKERS { 1 } else { 2 };
                counts[tier] += 1;
            }
        }
        // 8000 stickers: about 6240 common, 1520 rare, 240 shiny.
        assert!((5900..6600).contains(&counts[0]), "{counts:?}");
        assert!((1300..1750).contains(&counts[1]), "{counts:?}");
        assert!((150..340).contains(&counts[2]), "{counts:?}");
    }

    #[test]
    fn pole_cijele_is_a_guess_of_the_parity() {
        let r = resolve(MatchGame::PoleCijele, ODD, &[1; 32], ODD, &[2; 32]);
        assert_eq!(r.opponent_wins, Some(true));
        assert_eq!(r.outcome[0] % 2, 1);
        assert_eq!(resolve(MatchGame::PoleCijele, EVEN, &[1; 32], ODD, &[2; 32]).opponent_wins, Some(false));
    }

    #[test]
    fn bliza_goes_to_the_closer_throw() {
        for i in 0..200u8 {
            let r = resolve(MatchGame::Bliza, 10, &[i; 32], 65, &[7; 32]);
            let [wall, mine, theirs, _] = r.outcome;
            let expected = (mine.abs_diff(wall) != theirs.abs_diff(wall)).then_some(theirs.abs_diff(wall) < mine.abs_diff(wall));
            assert_eq!(r.opponent_wins, expected);
            assert!((40..=90).contains(&wall));
            assert!(mine <= 15 && (60..=70).contains(&theirs));
        }
    }

    #[test]
    fn sareno_jednako_calls_match_the_flips() {
        let r = resolve(MatchGame::SarenoJednako, 0, &[3; 32], SAME, &[4; 32]);
        let same = r.outcome[0] == r.outcome[1];
        assert_eq!(r.opponent_wins, Some(same));
    }

    #[test]
    fn unreported_days_count_as_lost() {
        assert_eq!(lost_days(3, 0b011, 0b001), 2);
        assert_eq!(lost_days(64, u64::MAX, 0), 0);
        assert_eq!(resolve_duel(2, 1).opponent_wins, Some(true));
        assert_eq!(resolve_duel(1, 1).opponent_wins, None);
    }
}
