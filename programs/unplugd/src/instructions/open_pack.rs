use anchor_lang::{prelude::*, solana_program::sysvar::SysvarId};
use solana_sha256_hasher::hashv;

use crate::{error::UnplugdError, games, state::*};

#[derive(Accounts)]
pub struct OpenPack<'info> {
    pub user: Signer<'info>,
    #[account(mut, seeds = [ALBUM_SEED, user.key().as_ref()], bump = album.bump, has_one = user)]
    pub album: Account<'info, Album>,
    /// CHECK: the SlotHashes sysvar, read raw (it is too big to deserialize).
    #[account(address = SlotHashes::id())]
    pub slot_hashes: UncheckedAccount<'info>,
}

/// Opens one pack: its stickers go into the album and into `last_pack` for the reveal.
pub fn handle_open_pack(ctx: Context<OpenPack>) -> Result<()> {
    let album = &mut ctx.accounts.album;
    require!(album.packs > 0, UnplugdError::NoPacks);

    // The newest slot hash (layout: u64 count, then (u64 slot, [u8; 32] hash)
    // newest first). Not secure randomness, but stickers are never money.
    let data = ctx.accounts.slot_hashes.try_borrow_data()?;
    let recent: &[u8] = data.get(16..48).unwrap_or(&[]);
    let slot = Clock::get()?.slot.to_le_bytes();
    let seed = hashv(&[recent, &slot, album.user.as_ref(), &album.packs_opened.to_le_bytes()]).to_bytes();

    let pack = games::draw_pack(&seed);
    album.give(&pack)?;
    album.last_pack = pack;
    album.packs -= 1;
    album.packs_opened = album.packs_opened.checked_add(1).ok_or(UnplugdError::Overflow)?;
    Ok(())
}
