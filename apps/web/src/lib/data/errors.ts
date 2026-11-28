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
