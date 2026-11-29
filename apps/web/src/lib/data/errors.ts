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
