//! T06: create_pool, join_pool, create_challenge, join_challenge.
// LiteSVM's FailedTransactionMetadata is large; boxing it in test helpers buys nothing.
#![allow(clippy::result_large_err)]

use {
    anchor_lang::{
        error::ERROR_CODE_OFFSET,
        prelude::{Clock, Pubkey},
        solana_program::{instruction::Instruction, system_program},
        AccountDeserialize, InstructionData, ToAccountMetas,
    },
    litesvm::{
        types::{FailedTransactionMetadata, TransactionMetadata},
        LiteSVM,
    },
    litesvm_token::{get_spl_account, spl_token, CreateAccount, CreateMint, MintTo},
    solana_keypair::Keypair,
    solana_message::{Message, VersionedMessage},
    solana_signer::Signer,
    solana_transaction::versioned::VersionedTransaction,
    unplugd::{error::UnplugdError, state::*, CreateChallengeArgs},
};

const USDC: u64 = 1_000_000;
const DAY: i64 = 24 * 60 * 60;

struct Env {
    svm: LiteSVM,
    creator: Keypair,
    mint: Pubkey,
    creator_token: Pubkey,
}

fn setup() -> Env {
    let mut svm = LiteSVM::new();
    let bytes = include_bytes!(concat!(env!("CARGO_TARGET_TMPDIR"), "/../deploy/unplugd.so"));
    svm.add_program(unplugd::id(), bytes).unwrap();
    let creator = Keypair::new();
    svm.airdrop(&creator.pubkey(), 10_000_000_000).unwrap();
    let mint = CreateMint::new(&mut svm, &creator).decimals(6).send().unwrap();
    let creator_token = token_account(&mut svm, &creator, &mint, &creator.pubkey(), 100 * USDC);
    Env { svm, creator, mint, creator_token }
}

/// A token account of `mint` for `owner`, holding `amount`. `payer` is the mint authority.
fn token_account(svm: &mut LiteSVM, payer: &Keypair, mint: &Pubkey, owner: &Pubkey, amount: u64) -> Pubkey {
    let account = CreateAccount::new(svm, payer, mint).owner(owner).send().unwrap();
    MintTo::new(svm, payer, mint, &account, amount).send().unwrap();
    account
}

/// A new player with SOL and 100 USDC of the env's mint.
fn player(env: &mut Env) -> (Keypair, Pubkey) {
    let player = Keypair::new();
    env.svm.airdrop(&player.pubkey(), 1_000_000_000).unwrap();
    let token = token_account(&mut env.svm, &env.creator, &env.mint, &player.pubkey(), 100 * USDC);
    (player, token)
}

fn send(svm: &mut LiteSVM, ix: Instruction, signer: &Keypair) -> Result<TransactionMetadata, FailedTransactionMetadata> {
    let msg = Message::new_with_blockhash(&[ix], Some(&signer.pubkey()), &svm.latest_blockhash());
    let tx = VersionedTransaction::try_new(VersionedMessage::Legacy(msg), &[signer]).unwrap();
    let result = svm.send_transaction(tx);
    svm.expire_blockhash();
    result
}

fn assert_err(result: Result<TransactionMetadata, FailedTransactionMetadata>, error: UnplugdError) {
    let failed = result.expect_err("transaction should fail");
    let code = format!("Custom({})", ERROR_CODE_OFFSET + error as u32);
    assert!(format!("{:?}", failed.err).contains(&code), "expected {code}, got {:?}\n{:?}", failed.err, failed.meta.logs);
}

fn read<T: AccountDeserialize>(svm: &LiteSVM, address: &Pubkey) -> T {
    let account = svm.get_account(address).expect("account exists");
    T::try_deserialize(&mut account.data.as_slice()).unwrap()
}

fn balance(svm: &LiteSVM, token: &Pubkey) -> u64 {
    get_spl_account::<spl_token::state::Account>(svm, token).unwrap().amount
}

fn pda(seeds: &[&[u8]]) -> Pubkey {
    Pubkey::find_program_address(seeds, &unplugd::id()).0
}

fn pool_pda(creator: &Pubkey, pool_id: u64) -> Pubkey {
    pda(&[POOL_SEED, creator.as_ref(), &pool_id.to_le_bytes()])
}

fn challenge_pda(pool: &Pubkey, challenge_id: u64) -> Pubkey {
    pda(&[CHALLENGE_SEED, pool.as_ref(), &challenge_id.to_le_bytes()])
}

fn create_pool_ix(creator: &Pubkey, mint: &Pubkey, pool_id: u64, name: &str, goal: u64) -> Instruction {
    let pool = pool_pda(creator, pool_id);
    Instruction::new_with_bytes(
        unplugd::id(),
        &unplugd::instruction::CreatePool { pool_id, name: name.to_string(), goal }.data(),
        unplugd::accounts::CreatePool {
            creator: *creator,
            pool,
            mint: *mint,
            pool_vault: pda(&[POOL_VAULT_SEED, pool.as_ref()]),
            token_program: spl_token::ID,
            system_program: system_program::ID,
        }
        .to_account_metas(None),
    )
}

fn join_pool_ix(member: &Pubkey, pool: &Pubkey) -> Instruction {
    Instruction::new_with_bytes(
        unplugd::id(),
        &unplugd::instruction::JoinPool {}.data(),
        unplugd::accounts::JoinPool { member: *member, pool: *pool }.to_account_metas(None),
    )
}

fn args(challenge_id: u64, start: i64) -> CreateChallengeArgs {
    CreateChallengeArgs {
        challenge_id,
        daily_limit_min: 180,
        stake: 50 * USDC,
        days: 14,
        start,
        oracle: Pubkey::new_unique(),
    }
}

fn create_challenge_ix(creator: &Pubkey, pool: &Pubkey, mint: &Pubkey, args: CreateChallengeArgs) -> Instruction {
    let challenge = challenge_pda(pool, args.challenge_id);
    Instruction::new_with_bytes(
        unplugd::id(),
        &unplugd::instruction::CreateChallenge { args }.data(),
        unplugd::accounts::CreateChallenge {
            creator: *creator,
            pool: *pool,
            mint: *mint,
            challenge,
            stake_vault: pda(&[STAKE_VAULT_SEED, challenge.as_ref()]),
            token_program: spl_token::ID,
            system_program: system_program::ID,
        }
        .to_account_metas(None),
    )
}

fn join_challenge_ix(user: &Pubkey, pool: &Pubkey, challenge: &Pubkey, mint: &Pubkey, user_token: &Pubkey) -> Instruction {
    Instruction::new_with_bytes(
        unplugd::id(),
        &unplugd::instruction::JoinChallenge {}.data(),
        unplugd::accounts::JoinChallenge {
            user: *user,
            pool: *pool,
            challenge: *challenge,
            mint: *mint,
            user_token: *user_token,
            stake_vault: pda(&[STAKE_VAULT_SEED, challenge.as_ref()]),
            participant: pda(&[PARTICIPANT_SEED, challenge.as_ref(), user.as_ref()]),
            token_program: spl_token::ID,
            system_program: system_program::ID,
        }
        .to_account_metas(None),
    )
}

fn now(svm: &LiteSVM) -> i64 {
    svm.get_sysvar::<Clock>().unix_timestamp
}

fn warp(svm: &mut LiteSVM, seconds: i64) {
    let mut clock = svm.get_sysvar::<Clock>();
    clock.unix_timestamp += seconds;
    svm.set_sysvar(&clock);
}

/// A pool with the creator in it, and a 14-day challenge starting now.
fn pool_with_challenge(env: &mut Env) -> (Pubkey, Pubkey) {
    let creator = env.creator.pubkey();
    send(&mut env.svm, create_pool_ix(&creator, &env.mint, 1, "Weekend on Hvar", 600 * USDC), &env.creator).unwrap();
    let pool = pool_pda(&creator, 1);
    let start = now(&env.svm);
    send(&mut env.svm, create_challenge_ix(&creator, &pool, &env.mint, args(1, start)), &env.creator).unwrap();
    (pool, challenge_pda(&pool, 1))
}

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
    assert_eq!(pool.collected, 0);
    assert_eq!(pool.members, vec![creator]);

    let vault = get_spl_account::<spl_token::state::Account>(&env.svm, &pda(&[POOL_VAULT_SEED, pool_key.as_ref()])).unwrap();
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
    let (pool, challenge_key) = pool_with_challenge(&mut env);

    let challenge: Challenge = read(&env.svm, &challenge_key);
    assert_eq!(challenge.pool, pool);
    assert_eq!(challenge.mode, Mode::Sot);
    assert_eq!(challenge.daily_limit_min, 180);
    assert_eq!(challenge.stake, 50 * USDC);
    assert_eq!(challenge.days, 14);
    assert_eq!(challenge.state, ChallengeState::Active);
    assert_eq!(challenge.participants, 0);

    let vault = get_spl_account::<spl_token::state::Account>(&env.svm, &pda(&[STAKE_VAULT_SEED, challenge_key.as_ref()])).unwrap();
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
    let mut try_args = |change: fn(&mut CreateChallengeArgs), error| {
        let mut a = args(1, start);
        change(&mut a);
        assert_err(send(&mut env.svm, create_challenge_ix(&creator, &pool, &env.mint, a), &env.creator), error);
    };
    try_args(|a| a.daily_limit_min = 0, UnplugdError::InvalidDailyLimit);
    try_args(|a| a.daily_limit_min = MINUTES_PER_DAY + 1, UnplugdError::InvalidDailyLimit);
    try_args(|a| a.days = 0, UnplugdError::InvalidDays);
    try_args(|a| a.days = MAX_DAYS + 1, UnplugdError::InvalidDays);
    try_args(|a| a.stake = 13, UnplugdError::StakeTooSmall);
    try_args(|a| a.start -= 1, UnplugdError::StartInPast);

    let (outsider, _) = player(&mut env);
    assert_err(
        send(&mut env.svm, create_challenge_ix(&outsider.pubkey(), &pool, &env.mint, args(2, start)), &outsider),
        UnplugdError::NotPoolMember,
    );
}

#[test]
fn join_challenge_moves_the_stake_into_the_vault() {
    let mut env = setup();
    let (pool, challenge) = pool_with_challenge(&mut env);
    let (ana, ana_token) = player(&mut env);
    send(&mut env.svm, join_pool_ix(&ana.pubkey(), &pool), &ana).unwrap();

    let creator = env.creator.pubkey();
    send(&mut env.svm, join_challenge_ix(&creator, &pool, &challenge, &env.mint, &env.creator_token), &env.creator).unwrap();
    send(&mut env.svm, join_challenge_ix(&ana.pubkey(), &pool, &challenge, &env.mint, &ana_token), &ana).unwrap();

    let vault = pda(&[STAKE_VAULT_SEED, challenge.as_ref()]);
    assert_eq!(balance(&env.svm, &vault), 100 * USDC);
    assert_eq!(balance(&env.svm, &ana_token), 50 * USDC);
    let state: Challenge = read(&env.svm, &challenge);
    assert_eq!(state.participants, 2);
    assert_eq!(state.total_staked, 100 * USDC);

    let participant: Participant = read(&env.svm, &pda(&[PARTICIPANT_SEED, challenge.as_ref(), ana.pubkey().as_ref()]));
    assert_eq!(participant.user, ana.pubkey());
    assert_eq!(participant.challenge, challenge);
    assert_eq!(participant.staked, 50 * USDC);
    assert_eq!(participant.lost, 0);
    assert_eq!(participant.reported_days, 0);
}

#[test]
fn join_challenge_twice_fails() {
    let mut env = setup();
    let (pool, challenge) = pool_with_challenge(&mut env);
    let creator = env.creator.pubkey();
    send(&mut env.svm, join_challenge_ix(&creator, &pool, &challenge, &env.mint, &env.creator_token), &env.creator).unwrap();

    let again = send(&mut env.svm, join_challenge_ix(&creator, &pool, &challenge, &env.mint, &env.creator_token), &env.creator);
    assert!(again.is_err(), "second join must fail");
    assert_eq!(balance(&env.svm, &env.creator_token), 50 * USDC, "the stake is paid only once");
}

#[test]
fn join_challenge_rejects_another_token() {
    let mut env = setup();
    let (pool, challenge) = pool_with_challenge(&mut env);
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
    let (pool, challenge) = pool_with_challenge(&mut env);
    let (outsider, token) = player(&mut env);
    assert_err(
        send(&mut env.svm, join_challenge_ix(&outsider.pubkey(), &pool, &challenge, &env.mint, &token), &outsider),
        UnplugdError::NotPoolMember,
    );
}

#[test]
fn join_challenge_closes_after_the_first_day() {
    let mut env = setup();
    let (pool, challenge) = pool_with_challenge(&mut env);
    let creator = env.creator.pubkey();
    warp(&mut env.svm, DAY);
    assert_err(
        send(&mut env.svm, join_challenge_ix(&creator, &pool, &challenge, &env.mint, &env.creator_token), &env.creator),
        UnplugdError::JoinClosed,
    );
}
