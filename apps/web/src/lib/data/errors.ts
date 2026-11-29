/** Thrown while the app cannot read from or write to the unplugd program (no wallet connected). */
export class NotConnectedError extends Error {
  override name = 'NotConnectedError'
  constructor() {
    super('Not connected to the unplugd program yet')
  }
}

export function isNotConnected(error: unknown): boolean {
  return error instanceof NotConnectedError
}

/** Thrown before sending when the wallet has less test USDC than the stake. */
export class NotEnoughUsdcError extends Error {
  override name = 'NotEnoughUsdcError'
  constructor() {
    super('Not enough test USDC for the stake')
  }
}

/** Free play (stake 0) is not possible yet: the deployed program still needs at least one base unit per day. */
export class FreePlayUnavailableError extends Error {
  override name = 'FreePlayUnavailableError'
  constructor() {
    super('Free play needs the program update that allows a stake of 0')
  }
}

/**
 * Thrown by a claim while the oracle is still putting the players' days on-chain.
 * Settling now would count every day not yet there as over the limit.
 */
export class ResultsPendingError extends Error {
  override name = 'ResultsPendingError'
  constructor() {
    super('The results are still being recorded on-chain')
  }
}
