//! T07: report_day, settle, claim_refund, propose / approve / execute_payout.
// LiteSVM's FailedTransactionMetadata is large; boxing it in test helpers buys nothing.
#![allow(clippy::result_large_err)]

mod common;

use {
    anchor_lang::{AnchorDeserialize, Discriminator},
    base64::{prelude::BASE64_STANDARD, Engine},
    common::*,
    litesvm::types::TransactionMetadata,
    litesvm_token::MintTo,
};

/// 50 USDC over 14 days.
const DAILY_LOSS: u64 = 50 * USDC / 14;

struct Game {
    env: Env,
    oracle: Keypair,
    pool: Pubkey,
    challenge: Pubkey,
}

/// A pool and a 14-day challenge that the creator has joined.
fn game() -> Game {
    let mut env = setup();
    let oracle = Keypair::new();
    env.svm.airdrop(&oracle.pubkey(), 1_000_000_000).unwrap();
    let (pool, challenge) = pool_with_challenge(&mut env, oracle.pubkey());
    let creator = env.creator.pubkey();
    send(&mut env.svm, join_challenge_ix(&creator, &pool, &challenge, &env.mint, &env.creator_token), &env.creator).unwrap();
    Game { env, oracle, pool, challenge }
}

impl Game {
    fn report(&mut self, day: u16, minutes: u16) -> TxResult {
        let ix = report_day_ix(&self.oracle.pubkey(), &self.pool, &self.challenge, &self.env.creator.pubkey(), &self.env.mint, day, minutes);
        send(&mut self.env.svm, ix, &self.oracle)
    }

    fn settle(&mut self) -> TxResult {
        send(&mut self.env.svm, settle_ix(&self.env.creator.pubkey(), &self.challenge), &self.env.creator)
    }

    fn claim(&mut self) -> TxResult {
        let creator = self.env.creator.pubkey();
        let ix = claim_refund_ix(&creator, &self.pool, &self.challenge, &self.env.mint, &self.env.creator_token);
        send(&mut self.env.svm, ix, &self.env.creator)
    }

    /// Moves the clock to the end of the challenge plus the grace period.
    fn finish(&mut self) {
        warp(&mut self.env.svm, 15 * DAY);
    }

    fn participant(&self) -> Participant {
        read(&self.env.svm, &participant_pda(&self.challenge, &self.env.creator.pubkey()))
    }

    fn pool(&self) -> Pool {
        read(&self.env.svm, &self.pool)
    }
}

#[test]
fn a_day_under_the_limit_keeps_the_stake() {
    let mut g = game();
    warp(&mut g.env.svm, DAY);
    g.report(0, 180).unwrap();

    assert_eq!(balance(&g.env.svm, &stake_vault_pda(&g.challenge)), 50 * USDC);
    assert_eq!(balance(&g.env.svm, &pool_vault_pda(&g.pool)), 0);
    assert_eq!(g.participant().reported_days, 0b1);
    assert_eq!(g.participant().lost_days, 0);
    assert_eq!(g.participant().lost, 0);
}

#[test]
fn a_day_over_the_limit_moves_the_daily_loss_to_the_pool() {
    let mut g = game();
    warp(&mut g.env.svm, 3 * DAY);
    g.report(2, 181).unwrap();

    assert_eq!(balance(&g.env.svm, &stake_vault_pda(&g.challenge)), 50 * USDC - DAILY_LOSS);
    assert_eq!(balance(&g.env.svm, &pool_vault_pda(&g.pool)), DAILY_LOSS);
    assert_eq!(g.participant().reported_days, 0b100);
    assert_eq!(g.participant().lost_days, 0b100);
    assert_eq!(g.participant().lost, DAILY_LOSS);
    assert_eq!(g.pool().collected, DAILY_LOSS);
}

#[test]
fn report_day_checks_the_oracle_and_the_day() {
    let mut g = game();
    assert_err(g.report(0, 10), UnplugdError::DayNotOver);
    warp(&mut g.env.svm, DAY);

    let impostor = Keypair::new();
    g.env.svm.airdrop(&impostor.pubkey(), 1_000_000_000).unwrap();
    let ix = report_day_ix(&impostor.pubkey(), &g.pool, &g.challenge, &g.env.creator.pubkey(), &g.env.mint, 0, 10);
    assert_err(send(&mut g.env.svm, ix, &impostor), UnplugdError::NotOracle);

    g.report(0, 10).unwrap();
    assert_err(g.report(0, 500), UnplugdError::DayAlreadyReported);
    assert_err(g.report(1, 10), UnplugdError::DayNotOver);
    assert_err(g.report(14, 10), UnplugdError::DayOutOfRange);
}

/// The `DayReported` event from a transaction's logs.
fn day_reported(meta: &TransactionMetadata) -> DayReported {
    let data = meta.logs.iter().find_map(|l| l.strip_prefix("Program data: ")).expect("event in the logs");
    let bytes = BASE64_STANDARD.decode(data).unwrap();
    assert_eq!(&bytes[..8], DayReported::DISCRIMINATOR);
    DayReported::try_from_slice(&bytes[8..]).unwrap()
}

#[test]
fn report_day_emits_the_minutes_of_the_day() {
    let mut g = game();
    warp(&mut g.env.svm, 2 * DAY);

    let under = day_reported(&g.report(0, 95).unwrap());
    assert_eq!((under.challenge, under.user), (g.challenge, g.env.creator.pubkey()));
    assert_eq!((under.day, under.minutes, under.over_limit, under.loss), (0, 95, false, 0));

    let over = day_reported(&g.report(1, 250).unwrap());
    assert_eq!((over.day, over.minutes, over.over_limit, over.loss), (1, 250, true, DAILY_LOSS));
}

#[test]
fn settle_waits_for_the_last_day_and_the_grace_period() {
    let mut g = game();
    assert_err(g.settle(), UnplugdError::ChallengeNotOver);
    warp(&mut g.env.svm, 14 * DAY);
    g.report(13, 10).unwrap();
    assert_err(g.settle(), UnplugdError::ChallengeNotOver);

    warp(&mut g.env.svm, DAY);
    g.settle().unwrap();
    assert_eq!(read::<Challenge>(&g.env.svm, &g.challenge).state, ChallengeState::Settled);
    assert_err(g.settle(), UnplugdError::ChallengeSettled);
    assert_err(g.report(12, 10), UnplugdError::ChallengeSettled);
}

#[test]
fn claim_refund_pays_back_what_was_not_lost() {
    let mut g = game();
    assert_err(g.claim(), UnplugdError::ChallengeNotSettled);
    g.finish();
    for day in 0..14 {
        let minutes = if day < 3 { 240 } else { 60 };
        g.report(day, minutes).unwrap();
    }
    g.settle().unwrap();
    g.claim().unwrap();

    assert_eq!(balance(&g.env.svm, &g.env.creator_token), 50 * USDC + (50 * USDC - 3 * DAILY_LOSS));
    assert_eq!(balance(&g.env.svm, &pool_vault_pda(&g.pool)), 3 * DAILY_LOSS);
    assert_eq!(balance(&g.env.svm, &stake_vault_pda(&g.challenge)), 0);
    let participant = g.participant();
    assert!(participant.refunded);
    assert_eq!(participant.lost_days, 0b111, "the history stays readable after the claim");
    assert_eq!(participant.lost, 3 * DAILY_LOSS);
    assert_err(g.claim(), UnplugdError::AlreadyRefunded);
}

#[test]
fn unreported_days_count_as_over_the_limit() {
    let mut g = game();
    g.finish();
    for day in 0..10 {
        g.report(day, 60).unwrap();
    }
    g.settle().unwrap();
    g.claim().unwrap();

    assert_eq!(balance(&g.env.svm, &g.env.creator_token), 50 * USDC + (50 * USDC - 4 * DAILY_LOSS));
    assert_eq!(balance(&g.env.svm, &pool_vault_pda(&g.pool)), 4 * DAILY_LOSS);
    assert_eq!(g.pool().collected, 4 * DAILY_LOSS);
    assert_eq!(g.participant().lost_days, 0b11_1100_0000_0000, "days 10-13 are marked lost");
    assert_eq!(g.participant().lost, 4 * DAILY_LOSS);
}

#[test]
fn losing_every_day_leaves_only_the_rounding() {
    let mut g = game();
    g.finish();
    for day in 0..14 {
        g.report(day, 600).unwrap();
    }
    g.settle().unwrap();
    g.claim().unwrap();

    // 50 USDC does not split evenly into 14 days; the remainder goes back to the player.
    assert_eq!(g.pool().collected, 14 * DAILY_LOSS);
    assert_eq!(balance(&g.env.svm, &g.env.creator_token), 50 * USDC + (50 * USDC - 14 * DAILY_LOSS));
}

/// A pool of three (creator, Ana, Luka) holding 100 USDC, and the organizer's token account.
fn crew_pool() -> (Env, Pubkey, Keypair, Keypair, Pubkey) {
    let mut env = setup();
    let creator = env.creator.pubkey();
    send(&mut env.svm, create_pool_ix(&creator, &env.mint, 1, "Weekend on Hvar", 600 * USDC), &env.creator).unwrap();
    let pool = pool_pda(&creator, 1);
    let (ana, _) = player(&mut env);
    let (luka, _) = player(&mut env);
    send(&mut env.svm, join_pool_ix(&ana.pubkey(), &pool), &ana).unwrap();
    send(&mut env.svm, join_pool_ix(&luka.pubkey(), &pool), &luka).unwrap();
    MintTo::new(&mut env.svm, &env.creator, &env.mint, &pool_vault_pda(&pool), 100 * USDC).send().unwrap();
    let organizer = token_account(&mut env.svm, &env.creator, &env.mint, &Pubkey::new_unique(), 0);
    (env, pool, ana, luka, organizer)
}

#[test]
fn a_payout_needs_a_majority() {
    let (mut env, pool, ana, luka, organizer) = crew_pool();
    let creator = env.creator.pubkey();
    send(&mut env.svm, propose_payout_ix(&creator, &pool, 0, &organizer, 60 * USDC), &env.creator).unwrap();
    let payout: Payout = read(&env.svm, &payout_pda(&pool, 0));
    assert_eq!(payout.approvals, vec![creator]);
    assert_eq!(read::<Pool>(&env.svm, &pool).payout_count, 1);

    // 1 of 3 is not a majority.
    assert_err(send(&mut env.svm, execute_payout_ix(&creator, &pool, 0, &env.mint, &organizer), &env.creator), UnplugdError::NotEnoughApprovals);
    assert_err(send(&mut env.svm, approve_payout_ix(&creator, &pool, 0), &env.creator), UnplugdError::AlreadyApproved);

    send(&mut env.svm, approve_payout_ix(&ana.pubkey(), &pool, 0), &ana).unwrap();
    send(&mut env.svm, execute_payout_ix(&luka.pubkey(), &pool, 0, &env.mint, &organizer), &luka).unwrap();

    assert_eq!(balance(&env.svm, &organizer), 60 * USDC);
    assert_eq!(balance(&env.svm, &pool_vault_pda(&pool)), 40 * USDC);
    assert_eq!(read::<Pool>(&env.svm, &pool).paid_out, 60 * USDC);
    assert!(read::<Payout>(&env.svm, &payout_pda(&pool, 0)).executed);
    assert_err(send(&mut env.svm, execute_payout_ix(&creator, &pool, 0, &env.mint, &organizer), &env.creator), UnplugdError::PayoutExecuted);
    assert_err(send(&mut env.svm, approve_payout_ix(&luka.pubkey(), &pool, 0), &luka), UnplugdError::PayoutExecuted);
}

#[test]
fn a_payout_checks_members_amount_and_recipient() {
    let (mut env, pool, ana, _luka, organizer) = crew_pool();
    let creator = env.creator.pubkey();
    let (outsider, outsider_token) = player(&mut env);

    assert_err(send(&mut env.svm, propose_payout_ix(&outsider.pubkey(), &pool, 0, &organizer, USDC), &outsider), UnplugdError::NotPoolMember);
    assert_err(send(&mut env.svm, propose_payout_ix(&creator, &pool, 0, &organizer, 0), &env.creator), UnplugdError::InvalidAmount);

    send(&mut env.svm, propose_payout_ix(&creator, &pool, 0, &organizer, 500 * USDC), &env.creator).unwrap();
    assert_err(send(&mut env.svm, approve_payout_ix(&outsider.pubkey(), &pool, 0), &outsider), UnplugdError::NotPoolMember);
    send(&mut env.svm, approve_payout_ix(&ana.pubkey(), &pool, 0), &ana).unwrap();
    assert_err(send(&mut env.svm, execute_payout_ix(&creator, &pool, 0, &env.mint, &organizer), &env.creator), UnplugdError::InsufficientPool);

    send(&mut env.svm, propose_payout_ix(&creator, &pool, 1, &organizer, 10 * USDC), &env.creator).unwrap();
    send(&mut env.svm, approve_payout_ix(&ana.pubkey(), &pool, 1), &ana).unwrap();
    assert_err(
        send(&mut env.svm, execute_payout_ix(&creator, &pool, 1, &env.mint, &outsider_token), &env.creator),
        UnplugdError::WrongRecipient,
    );
}

#[test]
fn a_short_day_challenge_runs_on_its_own_clock() {
    let mut env = setup();
    let oracle = Keypair::new();
    env.svm.airdrop(&oracle.pubkey(), 1_000_000_000).unwrap();
    let creator = env.creator.pubkey();
    send(&mut env.svm, create_pool_ix(&creator, &env.mint, 1, "Demo", 10 * USDC), &env.creator).unwrap();
    let pool = pool_pda(&creator, 1);
    let day = 300;
    let short = CreateChallengeArgs { days: 3, day_seconds: day as u32, daily_limit_min: 2, ..args(1, now(&env.svm), oracle.pubkey()) };
    send(&mut env.svm, create_challenge_ix(&creator, &pool, &env.mint, short), &env.creator).unwrap();
    let challenge = challenge_pda(&pool, 1);
    send(&mut env.svm, join_challenge_ix(&creator, &pool, &challenge, &env.mint, &env.creator_token), &env.creator).unwrap();
    let report = |env: &mut Env, d: u16| {
        let ix = report_day_ix(&oracle.pubkey(), &pool, &challenge, &creator, &env.mint, d, 60);
        send(&mut env.svm, ix, &oracle)
    };

    warp(&mut env.svm, day - 1);
    assert_err(report(&mut env, 0), UnplugdError::DayNotOver);
    warp(&mut env.svm, 1);
    // 60 minutes do not fit a 5-minute day: counted as 5, over the 2-minute limit.
    let meta = report(&mut env, 0).unwrap();
    let event = day_reported(&meta);
    assert_eq!((event.minutes, event.over_limit), (5, true));
    let (late, late_token) = player(&mut env);
    send(&mut env.svm, join_pool_ix(&late.pubkey(), &pool), &late).unwrap();
    assert_err(
        send(&mut env.svm, join_challenge_ix(&late.pubkey(), &pool, &challenge, &env.mint, &late_token), &late),
        UnplugdError::JoinClosed,
    );

    // Three days, then one more for the oracle.
    warp(&mut env.svm, 3 * day - 1);
    assert_err(send(&mut env.svm, settle_ix(&creator, &challenge), &env.creator), UnplugdError::ChallengeNotOver);
    warp(&mut env.svm, 1);
    send(&mut env.svm, settle_ix(&creator, &challenge), &env.creator).unwrap();
}

#[test]
fn free_play_runs_without_money() {
    let mut env = setup();
    let oracle = Keypair::new();
    env.svm.airdrop(&oracle.pubkey(), 1_000_000_000).unwrap();
    let creator = env.creator.pubkey();
    send(&mut env.svm, create_pool_ix(&creator, &env.mint, 1, "Just for fun", 10 * USDC), &env.creator).unwrap();
    let pool = pool_pda(&creator, 1);
    let free = CreateChallengeArgs { stake: 0, days: 2, ..args(1, now(&env.svm), oracle.pubkey()) };
    send(&mut env.svm, create_challenge_ix(&creator, &pool, &env.mint, free), &env.creator).unwrap();
    let challenge = challenge_pda(&pool, 1);
    send(&mut env.svm, join_challenge_ix(&creator, &pool, &challenge, &env.mint, &env.creator_token), &env.creator).unwrap();

    warp(&mut env.svm, DAY);
    let over = report_day_ix(&oracle.pubkey(), &pool, &challenge, &creator, &env.mint, 0, 600);
    send(&mut env.svm, over, &oracle).unwrap();
    let participant: Participant = read(&env.svm, &participant_pda(&challenge, &creator));
    assert_eq!((participant.lost_days, participant.lost), (0b1, 0), "the day counts, no money moves");

    warp(&mut env.svm, 2 * DAY);
    send(&mut env.svm, settle_ix(&creator, &challenge), &env.creator).unwrap();
    send(&mut env.svm, claim_refund_ix(&creator, &pool, &challenge, &env.mint, &env.creator_token), &env.creator).unwrap();
    assert_eq!(balance(&env.svm, &env.creator_token), 100 * USDC);
    assert_eq!(balance(&env.svm, &pool_vault_pda(&pool)), 0);
}
