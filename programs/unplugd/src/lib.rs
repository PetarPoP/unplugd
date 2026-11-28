use anchor_lang::prelude::*;

declare_id!("9ihAc5TyXGFkX4jSXwJ5uCMjxR9MNBJa4TodzrL1Reze");

#[program]
pub mod unplugd {
    use super::*;

    /// Placeholder from T02 so the workspace builds and tests end to end.
    pub fn initialize(_ctx: Context<Initialize>) -> Result<()> {
        msg!("unplugd is live");
        Ok(())
    }
}

#[derive(Accounts)]
pub struct Initialize<'info> {
    pub signer: Signer<'info>,
}
