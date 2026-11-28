# programs/unplugd

The Anchor program (AGENTS.md §6.3). Tests are in `tests/` next to
`src/` and run in-process with LiteSVM, so no validator is needed.

## Setup (once)

```sh
# Solana CLI, Agave 3.1.x (Anchor 1.1 cannot build with Agave 4.x)
sh -c "$(curl -sSfL https://release.anza.xyz/v3.1.14/install)"
# Anchor CLI
cargo install anchor-cli --version 1.1.2 --locked
```

`rust-toolchain.toml` pins Rust 1.89.0; rustup installs it on the first build.

## Build and test

```sh
anchor build    # target/deploy/unplugd.so and target/idl/unplugd.json
anchor test     # builds, then runs `cargo test` (LiteSVM)
```

The tests load `target/deploy/unplugd.so`, so run `anchor build` before
a plain `cargo test`.

## IDL

`idl/unplugd.json` is committed so the web app can generate its client
without Rust. After any program change:

```sh
anchor build && cp target/idl/unplugd.json programs/unplugd/idl/unplugd.json
```

## Program ID

`declare_id!` and `Anchor.toml` hold the ID. `anchor build` creates
`target/deploy/unplugd-keypair.json` if it is missing. The keypair is
not in git, so your local one does not match the ID. That is fine for
the tests. Do not run `anchor keys sync`: only the deploy task (T21)
changes the ID, with the real keypair from `sec`.
