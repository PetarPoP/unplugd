// Limits of the unplugd program (programs/unplugd/src/state.rs), shared by the
// form checks and the transaction builders.
export const SECONDS_PER_DAY = 86_400
export const MAX_DAYS = 64
/** Shortest demo day, in whole minutes (T33). */
export const MIN_DAY_SECONDS = 120
/** Pool name, in UTF-8 bytes. */
export const MAX_NAME_BYTES = 40
/** Largest u64: stake and pool target. */
export const MAX_U64 = 2n ** 64n - 1n
