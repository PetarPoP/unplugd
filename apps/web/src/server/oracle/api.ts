// Server function for the page (T45): after the last day, Home asks the oracle
// to put every player's stored days on-chain. It only reports what the phones
// sent and is idempotent, so no session is needed.
import { createServerFn } from '@tanstack/react-start'
import { address } from '@solana/kit'
import { finalizeIfOver } from './final'

/** How many players were reported on-chain just now (0 when there was nothing to do); the page reloads when it is above 0. */
export const finalizeMyChallenge = createServerFn({ method: 'POST' })
  .validator((input: unknown) => {
    const challengeAddress = (input as { challengeAddress?: unknown } | null)?.challengeAddress
    if (typeof challengeAddress !== 'string') throw new Error('challengeAddress is required')
    return { challengeAddress: address(challengeAddress) }
  })
  .handler(async ({ data }): Promise<{ reported: number }> => {
    const { env } = await import('cloudflare:workers')
    const summary = await finalizeIfOver(env.DB, data.challengeAddress)
    return { reported: summary?.reported ?? 0 }
  })
