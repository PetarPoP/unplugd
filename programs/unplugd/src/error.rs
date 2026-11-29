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
    #[msg("Only the challenge's oracle can report days")]
    NotOracle,
    #[msg("This day is not part of the challenge")]
    DayOutOfRange,
    #[msg("This day was already reported")]
    DayAlreadyReported,
    #[msg("This day is not over yet")]
    DayNotOver,
    #[msg("The challenge is not over yet")]
    ChallengeNotOver,
    #[msg("The challenge is already settled")]
    ChallengeSettled,
    #[msg("The challenge is not settled yet")]
    ChallengeNotSettled,
    #[msg("The payout amount must be more than zero")]
    InvalidAmount,
    #[msg("Already approved this payout")]
    AlreadyApproved,
    #[msg("A payout needs approval from more than half of the members")]
    NotEnoughApprovals,
    #[msg("This payout was already executed")]
    PayoutExecuted,
    #[msg("The pool does not hold enough for this payout")]
    InsufficientPool,
    #[msg("This is not the payout's recipient")]
    WrongRecipient,
    #[msg("The refund was already claimed")]
    AlreadyRefunded,
    #[msg("A day lasts whole minutes, between 120 and 86400 seconds")]
    InvalidDayLength,
    #[msg("A short day needs a daily limit shorter than the day")]
    LimitLongerThanDay,
    #[msg("No unopened packs")]
    NoPacks,
    #[msg("There is no such sticker")]
    InvalidSticker,
    #[msg("Only duplicates can be bet: you always keep one of each sticker")]
    NotADuplicate,
    #[msg("Bet between 1 and 5 stickers, and as many as the challenger")]
    InvalidBet,
    #[msg("You cannot play against yourself")]
    SelfMatch,
    #[msg("This is not your match")]
    NotYourMatch,
    #[msg("This match is not open")]
    MatchNotOpen,
    #[msg("This match is not waiting for a reveal")]
    MatchNotAccepted,
    #[msg("That pick is not allowed in this game")]
    InvalidPick,
    #[msg("The reveal does not match the commitment")]
    BadReveal,
    #[msg("The challenger can still reveal")]
    RevealStillOpen,
    #[msg("A duel needs both players in its challenge, before day 1 is over")]
    InvalidDuel,
    #[msg("The duel's challenge is not over yet")]
    DuelNotOver,
}
