//! T45: report_days records a whole challenge for one player in one transaction.
// LiteSVM's FailedTransactionMetadata is large; boxing it in test helpers buys nothing.
#![allow(clippy::result_large_err)]

mod common;

use {
    anchor_lang::{AnchorDeserialize, Discriminator},
    base64::{prelude::BASE64_STANDARD, Engine},
    common::*,
    litesvm::types::TransactionMetadata,
    unplugd::NO_REPORT,
};

/// 50 USDC over 14 days.
const DAILY_LOSS: u64 = 50 * USDC / 14;

struct Game {
    env: Env,
    oracle: Keypair,
    pool: Pubkey,
    challenge: Pubkey,
}

/// A pool and a 14-day challenge (limit 180 min) that the creator has joined.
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
    fn report_days(&mut self, minutes: Vec<u16>) -> TxResult {
        let ix = report_days_ix(&self.oracle.pubkey(), &self.pool, &self.challenge, &self.env.creator.pubkey(), &self.env.mint, minutes);
        send(&mut self.env.svm, ix, &self.oracle)
    }

    fn report_day(&mut self, day: u16, minutes: u16) -> TxResult {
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

    /// The moment the last day is over.
    fn last_day_over(&mut self) {
        warp(&mut self.env.svm, 14 * DAY);
    }

    fn participant(&self) -> Participant {
        read(&self.env.svm, &participant_pda(&self.challenge, &self.env.creator.pubkey()))
    }

    fn pool(&self) -> Pool {
        read(&self.env.svm, &self.pool)
    }

    fn stake_vault(&self) -> u64 {
        balance(&self.env.svm, &stake_vault_pda(&self.challenge))
    }

    fn pool_vault(&self) -> u64 {
        balance(&self.env.svm, &pool_vault_pda(&self.pool))
    }
}

/// Every `DayReported` event of a transaction, in order.
fn events(meta: &TransactionMetadata) -> Vec<DayReported> {
    meta.logs
        .iter()
        .filter_map(|l| l.strip_prefix("Program data: "))
        .map(|data| {
            let bytes = BASE64_STANDARD.decode(data).unwrap();
            assert_eq!(&bytes[..8], DayReported::DISCRIMINATOR);
            DayReported::try_from_slice(&bytes[8..]).unwrap()
        })
        .collect()
}

#[test]
fn all_days_within_the_limit_move_nothing() {
    let mut g = game();
    g.last_day_over();
    let meta = g.report_days(vec![60; 14]).unwrap();

    assert_eq!(g.stake_vault(), 50 * USDC);
    assert_eq!(g.pool_vault(), 0);
    assert_eq!(g.participant().reported_days, (1 << 14) - 1);
    assert_eq!(g.participant().lost_days, 0);
    assert_eq!(g.participant().lost, 0);
    assert_eq!(g.pool().collected, 0);
    assert_eq!(events(&meta).len(), 14);
}

#[test]
fn lost_days_move_in_one_transfer_and_emit_one_event_per_day() {
    let mut g = game();
    g.last_day_over();
    let mut minutes = vec![60u16; 14];
    minutes[0] = 181;
    minutes[5] = 600;
    minutes[13] = 1000;
    let meta = g.report_days(minutes).unwrap();

    assert_eq!(g.stake_vault(), 50 * USDC - 3 * DAILY_LOSS);
    assert_eq!(g.pool_vault(), 3 * DAILY_LOSS);
    assert_eq!(g.pool().collected, 3 * DAILY_LOSS);
    let participant = g.participant();
    assert_eq!(participant.lost, 3 * DAILY_LOSS);
    assert_eq!(participant.lost_days, 1 | 1 << 5 | 1 << 13);
    assert_eq!(participant.reported_days, (1 << 14) - 1);

    let events = events(&meta);
    assert_eq!(events.len(), 14);
    for (day, event) in events.iter().enumerate() {
        assert_eq!((event.challenge, event.user, event.day as usize), (g.challenge, g.env.creator.pubkey(), day));
    }
    assert_eq!((events[0].minutes, events[0].over_limit, events[0].loss), (181, true, DAILY_LOSS));
    assert_eq!((events[1].minutes, events[1].over_limit, events[1].loss), (60, false, 0));
    assert_eq!((events[13].minutes, events[13].over_limit, events[13].loss), (1000, true, DAILY_LOSS));
    // Only one token transfer: the transaction has a single Transfer log from the token program.
    let transfers = meta.logs.iter().filter(|l| l.contains("Instruction: TransferChecked")).count();
    assert_eq!(transfers, 1);
}

#[test]
fn unreported_days_stay_unreported_and_claim_refund_charges_them() {
    let mut g = game();
    g.last_day_over();
    let mut minutes = vec![60u16; 12];
    minutes[3] = NO_REPORT;
    // Days 12 and 13 are past the end of the list.
    let meta = g.report_days(minutes).unwrap();

    assert_eq!(events(&meta).len(), 11);
    let participant = g.participant();
    assert_eq!(participant.reported_days, ((1 << 12) - 1) & !(1 << 3));
    assert_eq!(participant.lost_days, 0);
    assert_eq!(g.pool_vault(), 0);

    warp(&mut g.env.svm, DAY);
    g.settle().unwrap();
    g.claim().unwrap();
    assert_eq!(g.pool_vault(), 3 * DAILY_LOSS);
    assert_eq!(g.pool().collected, 3 * DAILY_LOSS);
    assert_eq!(g.participant().lost_days, 1 << 3 | 1 << 12 | 1 << 13);
    assert_eq!(balance(&g.env.svm, &g.env.creator_token), 50 * USDC + (50 * USDC - 3 * DAILY_LOSS));
}

#[test]
fn it_waits_for_the_last_day_to_end() {
    let mut g = game();
    assert_err(g.report_days(vec![60; 14]), UnplugdError::DayNotOver);
    warp(&mut g.env.svm, 14 * DAY - 1);
    assert_err(g.report_days(vec![60; 14]), UnplugdError::DayNotOver);
    warp(&mut g.env.svm, 1);
    g.report_days(vec![60; 14]).unwrap();
}

#[test]
fn only_the_oracle_can_report() {
    let mut g = game();
    g.last_day_over();
    let impostor = Keypair::new();
    g.env.svm.airdrop(&impostor.pubkey(), 1_000_000_000).unwrap();
    let ix = report_days_ix(&impostor.pubkey(), &g.pool, &g.challenge, &g.env.creator.pubkey(), &g.env.mint, vec![600; 14]);
    assert_err(send(&mut g.env.svm, ix, &impostor), UnplugdError::NotOracle);
}

#[test]
fn more_entries_than_days_are_refused() {
    let mut g = game();
    g.last_day_over();
    assert_err(g.report_days(vec![60; 15]), UnplugdError::TooManyDays);
    g.report_days(vec![60; 14]).unwrap();
}

#[test]
fn it_skips_days_that_report_day_already_recorded() {
    let mut g = game();
    warp(&mut g.env.svm, 2 * DAY);
    g.report_day(0, 500).unwrap();
    g.report_day(1, 10).unwrap();
    assert_eq!(g.pool_vault(), DAILY_LOSS);

    warp(&mut g.env.svm, 12 * DAY);
    // Day 0 is sent again, now under the limit; the first report stays.
    let mut minutes = vec![60u16; 14];
    minutes[0] = 10;
    minutes[2] = 300;
    let meta = g.report_days(minutes).unwrap();

    let events = events(&meta);
    assert_eq!(events.len(), 12, "days 0 and 1 are skipped");
    assert_eq!(events[0].day, 2);
    assert_eq!(g.pool_vault(), 2 * DAILY_LOSS);
    assert_eq!(g.pool().collected, 2 * DAILY_LOSS);
    let participant = g.participant();
    assert_eq!(participant.lost, 2 * DAILY_LOSS);
    assert_eq!(participant.lost_days, 0b101);
    assert_eq!(participant.reported_days, (1 << 14) - 1);
}

#[test]
fn losing_every_day_never_takes_more_than_the_stake() {
    let mut g = game();
    g.last_day_over();
    let meta = g.report_days(vec![u16::MAX - 1; 14]).unwrap();

    // 50 USDC does not split evenly into 14 days; the remainder stays in the stake.
    assert_eq!(g.participant().lost, 14 * DAILY_LOSS);
    assert!(g.participant().lost <= g.participant().staked);
    assert_eq!(g.stake_vault(), 50 * USDC - 14 * DAILY_LOSS);
    assert_eq!(g.pool_vault(), 14 * DAILY_LOSS);
    let events = events(&meta);
    assert!(events.iter().all(|e| e.over_limit && e.loss == DAILY_LOSS && e.minutes == 1440));
}

#[test]
fn a_second_call_with_nothing_new_fails() {
    let mut g = game();
    g.last_day_over();
    let mut minutes = vec![60u16; 14];
    minutes[4] = NO_REPORT;
    g.report_days(minutes.clone()).unwrap();
    assert_err(g.report_days(minutes), UnplugdError::NothingToReport);
    assert_err(g.report_days(vec![]), UnplugdError::NothingToReport);
    assert_err(g.report_days(vec![NO_REPORT; 14]), UnplugdError::NothingToReport);

    // A day that was missing the first time can still be added.
    let mut late = vec![NO_REPORT; 14];
    late[4] = 500;
    g.report_days(late).unwrap();
    assert_eq!(g.participant().lost_days, 1 << 4);
    assert_eq!(g.pool_vault(), DAILY_LOSS);
}

#[test]
fn it_is_refused_after_settle() {
    let mut g = game();
    warp(&mut g.env.svm, 15 * DAY);
    g.settle().unwrap();
    assert_err(g.report_days(vec![60; 14]), UnplugdError::ChallengeSettled);
}
