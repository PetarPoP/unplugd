//! T34: albums, packs and sticker matches.
// LiteSVM's FailedTransactionMetadata is large; boxing it in test helpers buys nothing.
#![allow(clippy::result_large_err)]

mod common;

use {
    common::*,
    unplugd::{games, CreateMatchArgs},
};

const SALT: [u8; 32] = [5; 32];

struct Crew {
    env: Env,
    oracle: Keypair,
    pool: Pubkey,
    challenge: Pubkey,
    ana: Keypair,
}

/// A 14-day challenge with the creator and Ana in it, so both have albums.
fn crew() -> Crew {
    let mut env = setup();
    let oracle = Keypair::new();
    env.svm.airdrop(&oracle.pubkey(), 1_000_000_000).unwrap();
    let (pool, challenge) = pool_with_challenge(&mut env, oracle.pubkey());
    let (ana, ana_token) = player(&mut env);
    send(&mut env.svm, join_pool_ix(&ana.pubkey(), &pool), &ana).unwrap();
    let creator = env.creator.pubkey();
    send(&mut env.svm, join_challenge_ix(&creator, &pool, &challenge, &env.mint, &env.creator_token), &env.creator).unwrap();
    send(&mut env.svm, join_challenge_ix(&ana.pubkey(), &pool, &challenge, &env.mint, &ana_token), &ana).unwrap();
    Crew { env, oracle, pool, challenge, ana }
}

impl Crew {
    fn album(&self, user: &Pubkey) -> Album {
        read(&self.env.svm, &album_pda(user))
    }

    fn total(&self, user: &Pubkey) -> u32 {
        self.album(user).counts.iter().map(|&c| u32::from(c)).sum()
    }

    fn report(&mut self, user: &Pubkey, day: u16, minutes: u16) {
        let ix = report_day_ix(&self.oracle.pubkey(), &self.pool, &self.challenge, user, &self.env.mint, day, minutes);
        send(&mut self.env.svm, ix, &self.oracle).unwrap();
    }

    /// The creator challenges Ana, betting `stickers`, committed to `secret`.
    fn challenge_ana(&mut self, game: MatchGame, stickers: Vec<u8>, secret: u8) -> (Pubkey, TxResult) {
        let creator = self.env.creator.pubkey();
        let args = CreateMatchArgs { match_id: 1, game, opponent: self.ana.pubkey(), stickers, commitment: games::commitment(secret, &SALT) };
        let duel = (game == MatchGame::Duel).then_some(self.challenge);
        let result = send(&mut self.env.svm, create_match_ix(&creator, args, duel.as_ref()), &self.env.creator);
        (match_pda(&creator, 1), result)
    }

    fn accept(&mut self, m: &Pubkey, stickers: Vec<u8>, pick: u8, duel: bool) -> TxResult {
        let duel = duel.then_some(self.challenge);
        send(&mut self.env.svm, accept_match_ix(&self.ana.pubkey(), m, stickers, pick, duel.as_ref()), &self.ana)
    }

    fn reveal(&mut self, m: &Pubkey, secret: u8, salt: [u8; 32]) -> TxResult {
        let ix = reveal_match_ix(&self.env.creator.pubkey(), &self.ana.pubkey(), m, secret, salt);
        send(&mut self.env.svm, ix, &self.env.creator)
    }
}

#[test]
fn joining_gives_an_album_with_a_welcome_pack_to_open() {
    let mut c = crew();
    let ana = c.ana.pubkey();
    let album = c.album(&ana);
    assert_eq!((album.user, album.packs, c.total(&ana)), (ana, WELCOME_PACKS, 0));

    send(&mut c.env.svm, open_pack_ix(&ana), &c.ana).unwrap();
    let album = c.album(&ana);
    assert_eq!((album.packs, album.packs_opened), (0, 1));
    assert_eq!(c.total(&ana), STICKERS_PER_PACK as u32);
    for id in album.last_pack {
        assert!(album.counts[usize::from(id)] >= 1);
    }
    assert_err(send(&mut c.env.svm, open_pack_ix(&ana), &c.ana), UnplugdError::NoPacks);
}

#[test]
fn days_under_the_limit_earn_packs_and_a_perfect_run_earns_more() {
    let mut c = crew();
    let ana = c.ana.pubkey();
    warp(&mut c.env.svm, 2 * DAY);
    c.report(&ana, 0, 100);
    c.report(&ana, 1, 200);
    assert_eq!(c.album(&ana).packs, WELCOME_PACKS + 1, "only the day under the limit earns a pack");

    // The creator reports all 14 days under the limit, then claims.
    let creator = c.env.creator.pubkey();
    warp(&mut c.env.svm, 12 * DAY);
    for day in 0..14 {
        c.report(&creator, day, 60);
    }
    warp(&mut c.env.svm, DAY);
    send(&mut c.env.svm, settle_ix(&creator, &c.challenge), &c.env.creator).unwrap();
    let ix = claim_refund_ix(&creator, &c.pool, &c.challenge, &c.env.mint, &c.env.creator_token);
    send(&mut c.env.svm, ix, &c.env.creator).unwrap();
    assert_eq!(c.album(&creator).packs, WELCOME_PACKS + 14 + PERFECT_RUN_PACKS);
}

#[test]
fn only_duplicates_can_be_bet() {
    let mut c = crew();
    let creator = c.env.creator.pubkey();
    set_stickers(&mut c.env.svm, &creator, &[(3, 1), (4, 2)]);
    let (_, result) = c.challenge_ana(MatchGame::SarenoJednako, vec![3], 0);
    assert_err(result, UnplugdError::NotADuplicate);
    // Betting both copies of #4 would leave none.
    let (_, result) = c.challenge_ana(MatchGame::SarenoJednako, vec![4, 4], 0);
    assert_err(result, UnplugdError::NotADuplicate);
    let (_, result) = c.challenge_ana(MatchGame::SarenoJednako, vec![], 0);
    assert_err(result, UnplugdError::InvalidBet);
}

#[test]
fn a_revealed_match_gives_the_winner_both_bets() {
    let mut c = crew();
    let (creator, ana) = (c.env.creator.pubkey(), c.ana.pubkey());
    set_stickers(&mut c.env.svm, &creator, &[(1, 3), (30, 2)]);
    set_stickers(&mut c.env.svm, &ana, &[(7, 2), (8, 2)]);
    let before = c.total(&creator) + c.total(&ana);

    let (m, result) = c.challenge_ana(MatchGame::PoleCijele, vec![1, 30], games::ODD);
    result.unwrap();
    assert_eq!(c.album(&creator).counts[1], 2, "the bet leaves the album");
    assert_err(c.accept(&m, vec![7], games::EVEN, false), UnplugdError::InvalidBet);
    c.accept(&m, vec![7, 8], games::EVEN, false).unwrap();
    assert_err(c.reveal(&m, games::EVEN, SALT), UnplugdError::BadReveal);
    assert_err(c.reveal(&m, games::ODD, [6; 32]), UnplugdError::BadReveal);
    c.reveal(&m, games::ODD, SALT).unwrap();

    // Ana guessed even, the stack was odd: the creator takes all four.
    let done: Match = read(&c.env.svm, &m);
    assert_eq!((done.state, done.winner), (MatchState::Done, creator));
    assert_eq!(done.outcome[0] % 2, 1);
    let mine = c.album(&creator);
    assert_eq!((mine.counts[1], mine.counts[30], mine.counts[7], mine.counts[8]), (3, 2, 1, 1));
    assert_eq!((mine.matches_won, mine.matches_played, c.album(&ana).matches_played), (1, 1, 1));
    assert_eq!(c.total(&creator) + c.total(&ana), before, "stickers move, none appear");
    assert_err(c.reveal(&m, games::ODD, SALT), UnplugdError::MatchNotAccepted);
}

#[test]
fn a_challenger_who_never_reveals_loses() {
    let mut c = crew();
    let (creator, ana) = (c.env.creator.pubkey(), c.ana.pubkey());
    set_stickers(&mut c.env.svm, &creator, &[(2, 2)]);
    set_stickers(&mut c.env.svm, &ana, &[(5, 2)]);
    let (m, result) = c.challenge_ana(MatchGame::Bliza, vec![2], 50);
    result.unwrap();
    assert_err(c.accept(&m, vec![5], 0, false), UnplugdError::InvalidPick);
    c.accept(&m, vec![5], 70, false).unwrap();

    let claim = claim_match_timeout_ix(&ana, &creator, &m);
    assert_err(send(&mut c.env.svm, claim.clone(), &c.ana), UnplugdError::RevealStillOpen);
    warp(&mut c.env.svm, REVEAL_SECONDS);
    send(&mut c.env.svm, claim, &c.ana).unwrap();
    let ana_album = c.album(&ana);
    assert_eq!((ana_album.counts[2], ana_album.counts[5]), (1, 2));
}

#[test]
fn an_unaccepted_match_can_be_taken_back() {
    let mut c = crew();
    let creator = c.env.creator.pubkey();
    set_stickers(&mut c.env.svm, &creator, &[(9, 4)]);
    let (m, result) = c.challenge_ana(MatchGame::SarenoJednako, vec![9, 9], 0);
    result.unwrap();
    assert_err(send(&mut c.env.svm, cancel_match_ix(&c.ana.pubkey(), &m), &c.ana), UnplugdError::NotYourMatch);
    send(&mut c.env.svm, cancel_match_ix(&creator, &m), &c.env.creator).unwrap();
    assert_eq!(c.album(&creator).counts[9], 4);
    assert!(c.env.svm.get_account(&m).is_none_or(|a| a.data.is_empty()), "the match account is closed");
}

#[test]
fn a_duel_goes_to_whoever_lost_fewer_days() {
    let mut c = crew();
    let (creator, ana) = (c.env.creator.pubkey(), c.ana.pubkey());
    set_stickers(&mut c.env.svm, &creator, &[(12, 2)]);
    set_stickers(&mut c.env.svm, &ana, &[(13, 3)]);
    let (m, result) = c.challenge_ana(MatchGame::Duel, vec![12], 0);
    result.unwrap();
    assert_err(c.accept(&m, vec![13], 0, false), UnplugdError::InvalidDuel);
    c.accept(&m, vec![13], 0, true).unwrap();
    assert_err(c.reveal(&m, 0, SALT), UnplugdError::MatchNotAccepted);

    // The creator goes over once; Ana never reports day 13, which counts as lost too, and goes over twice.
    warp(&mut c.env.svm, 14 * DAY);
    for day in 0..14 {
        c.report(&creator, day, if day == 3 { 500 } else { 60 });
        if day < 13 {
            c.report(&ana, day, if day < 2 { 500 } else { 60 });
        }
    }
    let resolve = resolve_duel_ix(&creator, &m, &c.challenge, &creator, &ana);
    assert_err(send(&mut c.env.svm, resolve.clone(), &c.env.creator), UnplugdError::DuelNotOver);
    warp(&mut c.env.svm, DAY);
    send(&mut c.env.svm, resolve, &c.env.creator).unwrap();

    let done: Match = read(&c.env.svm, &m);
    assert_eq!((done.winner, done.outcome[0], done.outcome[1]), (creator, 1, 3));
    assert_eq!(c.album(&creator).counts[13], 1);
}

#[test]
fn a_duel_closes_after_the_first_day() {
    let mut c = crew();
    let creator = c.env.creator.pubkey();
    set_stickers(&mut c.env.svm, &creator, &[(12, 2)]);
    warp(&mut c.env.svm, DAY);
    let (_, result) = c.challenge_ana(MatchGame::Duel, vec![12], 0);
    assert_err(result, UnplugdError::InvalidDuel);
}
