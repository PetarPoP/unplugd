// Server functions for the page (T45). After the last day the oracle puts
// every player's stored days on-chain; before it, the stored days are what
// Home and Stats show for days the chain does not have yet. Both only touch
// what the phones sent and are idempotent, so no session is needed.
import { createServerFn } from '@tanstack/react-start'
import { address } from '@solana/kit'
import { chainReportsOfChallenge } from '../db/chainReports'
import { finalizeIfOver } from './finalize'

function challengeInput(input: unknown) {
  const challengeAddress = (input as { challengeAddress?: unknown } | null)?.challengeAddress
  if (typeof challengeAddress !== 'string') throw new Error('challengeAddress is required')
  return { challengeAddress: address(challengeAddress), claim: (input as { claim?: unknown }).claim === true }
}

/**
 * `reported`: players put on-chain just now (the page reloads when above 0).
 * `done`: nobody is left to report; a claim only settles once it is true.
 * `claim` skips the cooldown that keeps Home's repeated calls cheap.
 */
export const finalizeMyChallenge = createServerFn({ method: 'POST' })
  .validator(challengeInput)
  .handler(async ({ data }): Promise<{ reported: number; failed: number; done: boolean }> => {
    const { env } = await import('cloudflare:workers')
    const { reported, failed, done } = await finalizeIfOver(env.DB, data.challengeAddress, {}, { cooldown: !data.claim })
    return { reported, failed, done }
  })

/** A day a phone sent that the oracle has not put on-chain yet (it goes on-chain after the last day). */
export interface StoredDay {
  wallet: string
  day: number
  minutes: number
}

/** The stored days of a challenge's players: what is known before the chain has it. */
export const getPendingReports = createServerFn({ method: 'POST' })
  .validator(challengeInput)
  .handler(async ({ data }): Promise<StoredDay[]> => {
    const { env } = await import('cloudflare:workers')
    return chainReportsOfChallenge(env.DB, data.challengeAddress)
  })
