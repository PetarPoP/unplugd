//! Shared setup and instruction builders for the LiteSVM tests.
// Each test file uses a different subset of these helpers.
#![allow(dead_code)]
// LiteSVM's FailedTransactionMetadata is large; boxing it in test helpers buys nothing.
#![allow(clippy::result_large_err)]

pub use {
    anchor_lang::prelude::{Clock, Pubkey},
    litesvm::LiteSVM,
    solana_keypair::Keypair,
    solana_signer::Signer,
    unplugd::{error::UnplugdError, state::*, CreateChallengeArgs},
};
use {
    anchor_lang::{
        error::ERROR_CODE_OFFSET,
        solana_program::{instruction::Instruction, system_program},
        AccountDeserialize, InstructionData, ToAccountMetas,
    },
    litesvm::types::{FailedTransactionMetadata, TransactionMetadata},
    litesvm_token::{get_spl_account, spl_token, CreateAccount, CreateMint, MintTo},
    solana_message::{Message, VersionedMessage},
    solana_transaction::versioned::VersionedTransaction,
};

pub type TxResult = Result<TransactionMetadata, FailedTransactionMetadata>;

pub const USDC: u64 = 1_000_000;
pub const DAY: i64 = 24 * 60 * 60;

pub struct Env {
    pub svm: LiteSVM,
    /// Creates the pool and the mint, and is the mint authority.
    pub creator: Keypair,
    pub mint: Pubkey,
    pub creator_token: Pubkey,
}

pub fn setup() -> Env {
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
pub fn token_account(svm: &mut LiteSVM, payer: &Keypair, mint: &Pubkey, owner: &Pubkey, amount: u64) -> Pubkey {
    let account = CreateAccount::new(svm, payer, mint).owner(owner).send().unwrap();
    if amount > 0 {
        MintTo::new(svm, payer, mint, &account, amount).send().unwrap();
    }
    account
}

/// A new player with SOL and 100 USDC of the env's mint.
pub fn player(env: &mut Env) -> (Keypair, Pubkey) {
    let player = Keypair::new();
    env.svm.airdrop(&player.pubkey(), 1_000_000_000).unwrap();
    let token = token_account(&mut env.svm, &env.creator, &env.mint, &player.pubkey(), 100 * USDC);
    (player, token)
}

pub fn send(svm: &mut LiteSVM, ix: Instruction, signer: &Keypair) -> TxResult {
    let msg = Message::new_with_blockhash(&[ix], Some(&signer.pubkey()), &svm.latest_blockhash());
    let tx = VersionedTransaction::try_new(VersionedMessage::Legacy(msg), &[signer]).unwrap();
    let result = svm.send_transaction(tx);
    svm.expire_blockhash();
    result
}

pub fn assert_err(result: TxResult, error: UnplugdError) {
    let failed = result.expect_err("transaction should fail");
    let code = format!("Custom({})", ERROR_CODE_OFFSET + error as u32);
    assert!(format!("{:?}", failed.err).contains(&code), "expected {code}, got {:?}\n{:?}", failed.err, failed.meta.logs);
}

pub fn read<T: AccountDeserialize>(svm: &LiteSVM, address: &Pubkey) -> T {
    let account = svm.get_account(address).expect("account exists");
    T::try_deserialize(&mut account.data.as_slice()).unwrap()
}

pub fn token(svm: &LiteSVM, address: &Pubkey) -> spl_token::state::Account {
    get_spl_account::<spl_token::state::Account>(svm, address).unwrap()
}

pub fn balance(svm: &LiteSVM, address: &Pubkey) -> u64 {
    token(svm, address).amount
}

pub fn pda(seeds: &[&[u8]]) -> Pubkey {
    Pubkey::find_program_address(seeds, &unplugd::id()).0
}

pub fn pool_pda(creator: &Pubkey, pool_id: u64) -> Pubkey {
    pda(&[POOL_SEED, creator.as_ref(), &pool_id.to_le_bytes()])
}

pub fn pool_vault_pda(pool: &Pubkey) -> Pubkey {
    pda(&[POOL_VAULT_SEED, pool.as_ref()])
}

pub fn challenge_pda(pool: &Pubkey, challenge_id: u64) -> Pubkey {
    pda(&[CHALLENGE_SEED, pool.as_ref(), &challenge_id.to_le_bytes()])
}

pub fn stake_vault_pda(challenge: &Pubkey) -> Pubkey {
    pda(&[STAKE_VAULT_SEED, challenge.as_ref()])
}

pub fn participant_pda(challenge: &Pubkey, user: &Pubkey) -> Pubkey {
    pda(&[PARTICIPANT_SEED, challenge.as_ref(), user.as_ref()])
}

pub fn album_pda(user: &Pubkey) -> Pubkey {
    pda(&[ALBUM_SEED, user.as_ref()])
}

pub fn match_pda(challenger: &Pubkey, match_id: u64) -> Pubkey {
    pda(&[MATCH_SEED, challenger.as_ref(), &match_id.to_le_bytes()])
}

pub fn payout_pda(pool: &Pubkey, payout_id: u64) -> Pubkey {
    pda(&[PAYOUT_SEED, pool.as_ref(), &payout_id.to_le_bytes()])
}

fn ix(data: impl InstructionData, accounts: impl ToAccountMetas) -> Instruction {
    Instruction::new_with_bytes(unplugd::id(), &data.data(), accounts.to_account_metas(None))
}

pub fn create_pool_ix(creator: &Pubkey, mint: &Pubkey, pool_id: u64, name: &str, goal: u64) -> Instruction {
    let pool = pool_pda(creator, pool_id);
    ix(
        unplugd::instruction::CreatePool { pool_id, name: name.to_string(), goal },
        unplugd::accounts::CreatePool {
            creator: *creator,
            pool,
            mint: *mint,
            pool_vault: pool_vault_pda(&pool),
            token_program: spl_token::ID,
            system_program: system_program::ID,
        },
    )
}

pub fn join_pool_ix(member: &Pubkey, pool: &Pubkey) -> Instruction {
    ix(unplugd::instruction::JoinPool {}, unplugd::accounts::JoinPool { member: *member, pool: *pool })
}

/// A 14-day, 3-hour, 50 USDC challenge. The daily loss is 50 / 14 USDC.
pub fn args(challenge_id: u64, start: i64, oracle: Pubkey) -> CreateChallengeArgs {
    CreateChallengeArgs { challenge_id, daily_limit_min: 180, stake: 50 * USDC, days: 14, start, oracle, day_seconds: DAY as u32 }
}

pub fn create_challenge_ix(creator: &Pubkey, pool: &Pubkey, mint: &Pubkey, args: CreateChallengeArgs) -> Instruction {
    let challenge = challenge_pda(pool, args.challenge_id);
    ix(
        unplugd::instruction::CreateChallenge { args },
        unplugd::accounts::CreateChallenge {
            creator: *creator,
            pool: *pool,
            mint: *mint,
            challenge,
            stake_vault: stake_vault_pda(&challenge),
            token_program: spl_token::ID,
            system_program: system_program::ID,
        },
    )
}

pub fn join_challenge_ix(user: &Pubkey, pool: &Pubkey, challenge: &Pubkey, mint: &Pubkey, user_token: &Pubkey) -> Instruction {
    ix(
        unplugd::instruction::JoinChallenge {},
        unplugd::accounts::JoinChallenge {
            user: *user,
            pool: *pool,
            challenge: *challenge,
            mint: *mint,
            user_token: *user_token,
            stake_vault: stake_vault_pda(challenge),
            participant: participant_pda(challenge, user),
            album: album_pda(user),
            token_program: spl_token::ID,
            system_program: system_program::ID,
        },
    )
}

pub fn report_day_ix(oracle: &Pubkey, pool: &Pubkey, challenge: &Pubkey, user: &Pubkey, mint: &Pubkey, day: u16, minutes: u16) -> Instruction {
    ix(
        unplugd::instruction::ReportDay { day, minutes },
        unplugd::accounts::ReportDay {
            oracle: *oracle,
            pool: *pool,
            challenge: *challenge,
            participant: participant_pda(challenge, user),
            album: album_pda(user),
            mint: *mint,
            stake_vault: stake_vault_pda(challenge),
            pool_vault: pool_vault_pda(pool),
            token_program: spl_token::ID,
        },
    )
}

pub fn settle_ix(caller: &Pubkey, challenge: &Pubkey) -> Instruction {
    ix(unplugd::instruction::Settle {}, unplugd::accounts::Settle { caller: *caller, challenge: *challenge })
}

pub fn claim_refund_ix(user: &Pubkey, pool: &Pubkey, challenge: &Pubkey, mint: &Pubkey, user_token: &Pubkey) -> Instruction {
    ix(
        unplugd::instruction::ClaimRefund {},
        unplugd::accounts::ClaimRefund {
            user: *user,
            pool: *pool,
            challenge: *challenge,
            participant: participant_pda(challenge, user),
            album: album_pda(user),
            mint: *mint,
            user_token: *user_token,
            stake_vault: stake_vault_pda(challenge),
            pool_vault: pool_vault_pda(pool),
            token_program: spl_token::ID,
        },
    )
}

pub fn propose_payout_ix(proposer: &Pubkey, pool: &Pubkey, payout_id: u64, recipient: &Pubkey, amount: u64) -> Instruction {
    ix(
        unplugd::instruction::ProposePayout { recipient: *recipient, amount },
        unplugd::accounts::ProposePayout {
            proposer: *proposer,
            pool: *pool,
            payout: payout_pda(pool, payout_id),
            system_program: system_program::ID,
        },
    )
}

pub fn approve_payout_ix(member: &Pubkey, pool: &Pubkey, payout_id: u64) -> Instruction {
    ix(
        unplugd::instruction::ApprovePayout {},
        unplugd::accounts::ApprovePayout { member: *member, pool: *pool, payout: payout_pda(pool, payout_id) },
    )
}

pub fn execute_payout_ix(caller: &Pubkey, pool: &Pubkey, payout_id: u64, mint: &Pubkey, recipient: &Pubkey) -> Instruction {
    ix(
        unplugd::instruction::ExecutePayout {},
        unplugd::accounts::ExecutePayout {
            caller: *caller,
            pool: *pool,
            payout: payout_pda(pool, payout_id),
            mint: *mint,
            recipient: *recipient,
            pool_vault: pool_vault_pda(pool),
            token_program: spl_token::ID,
        },
    )
}

pub fn now(svm: &LiteSVM) -> i64 {
    svm.get_sysvar::<Clock>().unix_timestamp
}

pub fn warp(svm: &mut LiteSVM, seconds: i64) {
    let mut clock = svm.get_sysvar::<Clock>();
    clock.unix_timestamp += seconds;
    svm.set_sysvar(&clock);
}

/// A pool with the creator in it, and a 14-day challenge starting now.
pub fn pool_with_challenge(env: &mut Env, oracle: Pubkey) -> (Pubkey, Pubkey) {
    let creator = env.creator.pubkey();
    send(&mut env.svm, create_pool_ix(&creator, &env.mint, 1, "Weekend on Hvar", 600 * USDC), &env.creator).unwrap();
    let pool = pool_pda(&creator, 1);
    let start = now(&env.svm);
    send(&mut env.svm, create_challenge_ix(&creator, &pool, &env.mint, args(1, start, oracle)), &env.creator).unwrap();
    (pool, challenge_pda(&pool, 1))
}

// ---- Stickers (T34) ----

pub fn open_pack_ix(user: &Pubkey) -> Instruction {
    use anchor_lang::{prelude::SlotHashes, solana_program::sysvar::SysvarId};
    ix(
        unplugd::instruction::OpenPack {},
        unplugd::accounts::OpenPack { user: *user, album: album_pda(user), slot_hashes: SlotHashes::id() },
    )
}

/// `duel`: the shared challenge, for a duel.
pub fn create_match_ix(challenger: &Pubkey, args: unplugd::CreateMatchArgs, duel: Option<&Pubkey>) -> Instruction {
    let sticker_match = match_pda(challenger, args.match_id);
    ix(
        unplugd::instruction::CreateMatch { args },
        unplugd::accounts::CreateMatch {
            challenger: *challenger,
            album: album_pda(challenger),
            sticker_match,
            duel_challenge: duel.copied(),
            duel_participant: duel.map(|c| participant_pda(c, challenger)),
            system_program: system_program::ID,
        },
    )
}

pub fn accept_match_ix(opponent: &Pubkey, sticker_match: &Pubkey, stickers: Vec<u8>, pick: u8, duel: Option<&Pubkey>) -> Instruction {
    ix(
        unplugd::instruction::AcceptMatch { stickers, pick, seed: [9; 32] },
        unplugd::accounts::AcceptMatch {
            opponent: *opponent,
            album: album_pda(opponent),
            sticker_match: *sticker_match,
            duel_challenge: duel.copied(),
            duel_participant: duel.map(|c| participant_pda(c, opponent)),
        },
    )
}

pub fn reveal_match_ix(challenger: &Pubkey, opponent: &Pubkey, sticker_match: &Pubkey, secret: u8, salt: [u8; 32]) -> Instruction {
    ix(
        unplugd::instruction::RevealMatch { secret, salt },
        unplugd::accounts::RevealMatch {
            challenger: *challenger,
            sticker_match: *sticker_match,
            challenger_album: album_pda(challenger),
            opponent_album: album_pda(opponent),
        },
    )
}

pub fn cancel_match_ix(challenger: &Pubkey, sticker_match: &Pubkey) -> Instruction {
    ix(
        unplugd::instruction::CancelMatch {},
        unplugd::accounts::CancelMatch { challenger: *challenger, album: album_pda(challenger), sticker_match: *sticker_match },
    )
}

pub fn claim_match_timeout_ix(opponent: &Pubkey, challenger: &Pubkey, sticker_match: &Pubkey) -> Instruction {
    ix(
        unplugd::instruction::ClaimMatchTimeout {},
        unplugd::accounts::ClaimMatchTimeout {
            opponent: *opponent,
            sticker_match: *sticker_match,
            challenger_album: album_pda(challenger),
            opponent_album: album_pda(opponent),
        },
    )
}

pub fn resolve_duel_ix(caller: &Pubkey, sticker_match: &Pubkey, challenge: &Pubkey, challenger: &Pubkey, opponent: &Pubkey) -> Instruction {
    ix(
        unplugd::instruction::ResolveDuel {},
        unplugd::accounts::ResolveDuel {
            caller: *caller,
            sticker_match: *sticker_match,
            duel_challenge: *challenge,
            challenger_participant: participant_pda(challenge, challenger),
            opponent_participant: participant_pda(challenge, opponent),
            challenger_album: album_pda(challenger),
            opponent_album: album_pda(opponent),
        },
    )
}

/// Writes sticker counts straight into an album, to set up a match.
pub fn set_stickers(svm: &mut LiteSVM, user: &Pubkey, counts: &[(u8, u16)]) {
    use anchor_lang::AccountSerialize;
    let address = album_pda(user);
    let mut album: Album = read(svm, &address);
    for &(id, n) in counts {
        album.counts[usize::from(id)] = n;
    }
    let mut account = svm.get_account(&address).unwrap();
    let mut data = Vec::new();
    album.try_serialize(&mut data).unwrap();
    account.data[..data.len()].copy_from_slice(&data);
    svm.set_account(address, account).unwrap();
}
