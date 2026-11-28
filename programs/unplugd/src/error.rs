use anchor_lang::prelude::*;

#[error_code]
pub enum UnplugdError {
    #[msg("The pool name is empty or longer than 40 bytes")]
    InvalidName,
    #[msg("The pool goal must be more than zero")]
    InvalidGoal,
    #[msg("Already a member of this pool")]
    AlreadyMember,
    #[msg("The pool is full")]
    PoolFull,
    #[msg("Only pool members can do this")]
    NotPoolMember,
    #[msg("The daily limit must be between 1 and 1440 minutes")]
    InvalidDailyLimit,
    #[msg("A challenge lasts between 1 and 64 days")]
    InvalidDays,
    #[msg("The stake must be at least one base unit per day")]
    StakeTooSmall,
    #[msg("The challenge cannot start in the past")]
    StartInPast,
    #[msg("Joining is closed after the first day")]
    JoinClosed,
    #[msg("This token is not the pool's token")]
    WrongMint,
    #[msg("Arithmetic overflow")]
    Overflow,
}
