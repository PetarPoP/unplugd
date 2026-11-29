//! T06: create_pool, join_pool, create_challenge, join_challenge.

mod common;

use {common::*, litesvm_token::CreateMint};

#[test]
fn create_pool_stores_the_pool_and_its_vault() {
    let mut env = setup();
    let creator = env.creator.pubkey();
    send(&mut env.svm, create_pool_ix(&creator, &env.mint, 7, "Weekend on Hvar", 600 * USDC), &env.creator).unwrap();

    let pool_key = pool_pda(&creator, 7);
    let pool: Pool = read(&env.svm, &pool_key);
    assert_eq!(pool.creator, creator);
    assert_eq!(pool.pool_id, 7);
    assert_eq!(pool.mint, env.mint);
    assert_eq!(pool.name, "Weekend on Hvar");
    assert_eq!(pool.goal, 600 * USDC);
    assert_eq!((pool.collected, pool.paid_out, pool.payout_count), (0, 0, 0));
    assert_eq!(pool.members, vec![creator]);

    let vault = token(&env.svm, &pool_vault_pda(&pool_key));
    assert_eq!(vault.owner, pool_key);
    assert_eq!(vault.mint, env.mint);
}

#[test]
fn create_pool_rejects_a_bad_name_or_goal() {
    let mut env = setup();
    let creator = env.creator.pubkey();
    assert_err(send(&mut env.svm, create_pool_ix(&creator, &env.mint, 1, "", USDC), &env.creator), UnplugdError::InvalidName);
    let long = "x".repeat(MAX_NAME_LEN + 1);
    assert_err(send(&mut env.svm, create_pool_ix(&creator, &env.mint, 1, &long, USDC), &env.creator), UnplugdError::InvalidName);
    assert_err(send(&mut env.svm, create_pool_ix(&creator, &env.mint, 1, "Karting", 0), &env.creator), UnplugdError::InvalidGoal);
}

#[test]
fn join_pool_adds_members_once_and_up_to_the_limit() {
    let mut env = setup();
    let creator = env.creator.pubkey();
    send(&mut env.svm, create_pool_ix(&creator, &env.mint, 1, "Karting", 100 * USDC), &env.creator).unwrap();
    let pool = pool_pda(&creator, 1);

    let (ana, _) = player(&mut env);
    send(&mut env.svm, join_pool_ix(&ana.pubkey(), &pool), &ana).unwrap();
    assert_eq!(read::<Pool>(&env.svm, &pool).members, vec![creator, ana.pubkey()]);
    assert_err(send(&mut env.svm, join_pool_ix(&ana.pubkey(), &pool), &ana), UnplugdError::AlreadyMember);

    for _ in 2..MAX_MEMBERS {
        let (member, _) = player(&mut env);
        send(&mut env.svm, join_pool_ix(&member.pubkey(), &pool), &member).unwrap();
    }
    assert_eq!(read::<Pool>(&env.svm, &pool).members.len(), MAX_MEMBERS);
    let (late, _) = player(&mut env);
    assert_err(send(&mut env.svm, join_pool_ix(&late.pubkey(), &pool), &late), UnplugdError::PoolFull);
}

#[test]
fn create_challenge_stores_the_rules() {
    let mut env = setup();
    let oracle = Pubkey::new_unique();
    let (pool, challenge_key) = pool_with_challenge(&mut env, oracle);

    let challenge: Challenge = read(&env.svm, &challenge_key);
    assert_eq!(challenge.pool, pool);
    assert_eq!(challenge.mode, Mode::Sot);
    assert_eq!(challenge.daily_limit_min, 180);
    assert_eq!(challenge.stake, 50 * USDC);
    assert_eq!(challenge.days, 14);
    assert_eq!(challenge.oracle, oracle);
    assert_eq!(challenge.state, ChallengeState::Active);
    assert_eq!(challenge.participants, 0);

    let vault = token(&env.svm, &stake_vault_pda(&challenge_key));
    assert_eq!(vault.owner, challenge_key);
    assert_eq!(vault.amount, 0);
}

#[test]
fn create_challenge_checks_the_rules_and_membership() {
    let mut env = setup();
    let creator = env.creator.pubkey();
    send(&mut env.svm, create_pool_ix(&creator, &env.mint, 1, "Karting", 100 * USDC), &env.creator).unwrap();
    let pool = pool_pda(&creator, 1);
    let start = now(&env.svm);
    let oracle = Pubkey::new_unique();
    let mut try_args = |change: fn(&mut CreateChallengeArgs), error| {
        let mut a = args(1, start, oracle);
        change(&mut a);
        assert_err(send(&mut env.svm, create_challenge_ix(&creator, &pool, &env.mint, a), &env.creator), error);
    };
    try_args(|a| a.daily_limit_min = 0, UnplugdError::InvalidDailyLimit);
    try_args(|a| a.daily_limit_min = MINUTES_PER_DAY + 1, UnplugdError::InvalidDailyLimit);
    try_args(|a| a.days = 0, UnplugdError::InvalidDays);
    try_args(|a| a.days = MAX_DAYS + 1, UnplugdError::InvalidDays);
    try_args(|a| a.stake = 13, UnplugdError::StakeTooSmall);
    try_args(|a| a.stake = 1, UnplugdError::StakeTooSmall);
    try_args(|a| a.start -= 1, UnplugdError::StartInPast);
    try_args(|a| a.day_seconds = MIN_DAY_SECONDS - 1, UnplugdError::InvalidDayLength);
    try_args(|a| a.day_seconds = SECONDS_PER_DAY + 1, UnplugdError::InvalidDayLength);
    // A 3-hour limit cannot be broken in a 10-minute day.
    try_args(|a| a.day_seconds = 600, UnplugdError::LimitLongerThanDay);
    try_args(|a| (a.day_seconds, a.daily_limit_min) = (600, 10), UnplugdError::LimitLongerThanDay);
    try_args(|a| (a.day_seconds, a.daily_limit_min) = (150, 1), UnplugdError::InvalidDayLength);

    let (outsider, _) = player(&mut env);
    assert_err(
        send(&mut env.svm, create_challenge_ix(&outsider.pubkey(), &pool, &env.mint, args(2, start, oracle)), &outsider),
        UnplugdError::NotPoolMember,
    );
}

#[test]
fn join_challenge_moves_the_stake_into_the_vault() {
    let mut env = setup();
    let (pool, challenge) = pool_with_challenge(&mut env, Pubkey::new_unique());
    let (ana, ana_token) = player(&mut env);
    send(&mut env.svm, join_pool_ix(&ana.pubkey(), &pool), &ana).unwrap();

    let creator = env.creator.pubkey();
    send(&mut env.svm, join_challenge_ix(&creator, &pool, &challenge, &env.mint, &env.creator_token), &env.creator).unwrap();
    send(&mut env.svm, join_challenge_ix(&ana.pubkey(), &pool, &challenge, &env.mint, &ana_token), &ana).unwrap();

    assert_eq!(balance(&env.svm, &stake_vault_pda(&challenge)), 100 * USDC);
    assert_eq!(balance(&env.svm, &ana_token), 50 * USDC);
    let state: Challenge = read(&env.svm, &challenge);
    assert_eq!(state.participants, 2);
    assert_eq!(state.total_staked, 100 * USDC);

    let participant: Participant = read(&env.svm, &participant_pda(&challenge, &ana.pubkey()));
    assert_eq!(participant.user, ana.pubkey());
    assert_eq!(participant.challenge, challenge);
    assert_eq!(participant.staked, 50 * USDC);
    assert_eq!(participant.lost, 0);
    assert_eq!(participant.reported_days, 0);
    assert_eq!(participant.lost_days, 0);
    assert!(!participant.refunded);
}

#[test]
fn join_challenge_twice_fails() {
    let mut env = setup();
    let (pool, challenge) = pool_with_challenge(&mut env, Pubkey::new_unique());
    let creator = env.creator.pubkey();
    send(&mut env.svm, join_challenge_ix(&creator, &pool, &challenge, &env.mint, &env.creator_token), &env.creator).unwrap();

    let again = send(&mut env.svm, join_challenge_ix(&creator, &pool, &challenge, &env.mint, &env.creator_token), &env.creator);
    assert!(again.is_err(), "second join must fail");
    assert_eq!(balance(&env.svm, &env.creator_token), 50 * USDC, "the stake is paid only once");
}

#[test]
fn join_challenge_rejects_another_token() {
    let mut env = setup();
    let (pool, challenge) = pool_with_challenge(&mut env, Pubkey::new_unique());
    let creator = env.creator.pubkey();
    let fake_mint = CreateMint::new(&mut env.svm, &env.creator).decimals(6).send().unwrap();
    let fake_token = token_account(&mut env.svm, &env.creator, &fake_mint, &creator, 100 * USDC);

    assert_err(
        send(&mut env.svm, join_challenge_ix(&creator, &pool, &challenge, &fake_mint, &fake_token), &env.creator),
        UnplugdError::WrongMint,
    );
}

#[test]
fn join_challenge_needs_pool_membership() {
    let mut env = setup();
    let (pool, challenge) = pool_with_challenge(&mut env, Pubkey::new_unique());
    let (outsider, token) = player(&mut env);
    assert_err(
        send(&mut env.svm, join_challenge_ix(&outsider.pubkey(), &pool, &challenge, &env.mint, &token), &outsider),
        UnplugdError::NotPoolMember,
    );
}

#[test]
fn join_challenge_closes_after_the_first_day() {
    let mut env = setup();
    let (pool, challenge) = pool_with_challenge(&mut env, Pubkey::new_unique());
    let creator = env.creator.pubkey();
    warp(&mut env.svm, DAY);
    assert_err(
        send(&mut env.svm, join_challenge_ix(&creator, &pool, &challenge, &env.mint, &env.creator_token), &env.creator),
        UnplugdError::JoinClosed,
    );
}
