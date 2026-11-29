import { useState } from 'react'
import {
  type Payout,
  type Pool,
  shortAddress,
  useApprovePayout,
  useExecutePayout,
  usePayouts,
  useProposePayout,
  useWallet,
} from '../lib/data'
import { errorText } from '../lib/errorText'
import { useI18n } from '../lib/i18n'
import { usdc as toUnits } from '../lib/solana/amount'
import { MonoLabel, NumberField } from './ui'

type Status = { pending: true } | { error: string } | null

/** Runs one transaction at a time and keeps its status line. */
function useSend() {
  const { t } = useI18n()
  const [status, setStatus] = useState<Status>(null)
  async function run(action: () => Promise<void>) {
    setStatus({ pending: true })
    try {
      await action()
      setStatus(null)
    } catch (e) {
      setStatus({ error: errorText(e, t) })
    }
  }
  const pending = status !== null && 'pending' in status
  const note = status && ('pending' in status ? t.pool.confirming : t.pool.failed(status.error))
  return { run, pending, note }
}

const smallButton = 'flex min-h-11 items-center justify-center rounded-full px-4 text-sm font-semibold disabled:opacity-60'

/** Payout proposals and votes (`propose_payout`, `approve_payout`, `execute_payout`). */
export function Payouts({ pool }: { pool: Pool }) {
  const { t } = useI18n()
  const payouts = usePayouts()
  const { address } = useWallet()
  const isMember = address !== null && pool.members.includes(address)
  return (
    <section aria-label={t.pool.payouts} className="flex flex-col gap-3 rounded-3xl bg-card p-4 lg:col-span-2">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 font-display text-[22px] font-bold">{t.pool.payouts}</h2>
        <p className="m-0 text-[13px] text-ink-soft">{t.pool.payoutsBody}</p>
      </div>
      {payouts.length === 0 ? (
        <p className="m-0 text-sm text-muted">{t.pool.noPayouts}</p>
      ) : (
        <ul className="stagger m-0 flex list-none flex-col gap-2 p-0">
          {payouts.map((p) => (
            <PayoutRow key={p.address} pool={pool} payout={p} canVote={isMember} />
          ))}
        </ul>
      )}
      {isMember && <ProposeForm pool={pool} />}
    </section>
  )
}

function PayoutRow({ pool, payout, canVote }: { pool: Pool; payout: Payout; canVote: boolean }) {
  const { t, usdc } = useI18n()
  const approve = useApprovePayout()
  const execute = useExecutePayout()
  const { run, pending, note } = useSend()
  const ready = payout.approvals >= payout.needed
  const who = payout.recipient ? shortAddress(payout.recipient) : t.pool.unknownRecipient
  return (
    <li className="flex flex-col gap-2 rounded-2xl bg-canvas p-3">
      <div className="flex items-center justify-between gap-3">
        <span className="flex flex-col">
          <span className="font-display text-xl font-bold">{usdc(payout.amount)} USDC</span>
          <span className="text-xs text-muted">{t.pool.payoutTo(who)}</span>
        </span>
        <span className="text-right text-xs font-semibold text-ink-soft">
          {payout.executed ? <span className="text-green">{t.pool.paid}</span> : t.pool.votes(payout.approvals, payout.needed)}
        </span>
      </div>
      {!payout.executed && canVote && (
        <PayoutAction
          voted={payout.approvedByMe}
          ready={ready}
          pending={pending}
          onVote={() => void run(() => approve(pool.address, payout.address))}
          onPay={() => void run(() => execute(pool.address, payout.address))}
        />
      )}
      {note && (
        <p role="status" className="m-0 text-xs text-ink-soft">
          {note}
        </p>
      )}
    </li>
  )
}

function PayoutAction(props: { voted: boolean; ready: boolean; pending: boolean; onVote: () => void; onPay: () => void }) {
  const { t } = useI18n()
  // A majority without a payment happens when the last vote came in without it; anyone can pay it then.
  if (props.ready) {
    return (
      <button type="button" disabled={props.pending} onClick={props.onPay} className={`${smallButton} bg-lime text-on-accent`}>
        {t.pool.payNow}
      </button>
    )
  }
  if (props.voted) return <span className="text-xs font-semibold text-green">{t.pool.voted}</span>
  return (
    <button type="button" disabled={props.pending} onClick={props.onVote} className={`${smallButton} bg-violet-soft text-ink`}>
      {t.pool.vote}
    </button>
  )
}

function ProposeForm({ pool }: { pool: Pool }) {
  const { t, usdc } = useI18n()
  const { address } = useWallet()
  const propose = useProposePayout()
  const { run, pending, note } = useSend()
  const available = pool.collected - pool.paidOut
  const [amount, setAmount] = useState(1)
  const [recipient, setRecipient] = useState(address ?? pool.members[0] ?? '')
  const units = toUnits(amount)
  const tooMuch = units > available
  const invalid = units <= 0n || tooMuch || !recipient

  return (
    <form
      className="flex flex-col gap-2 border-t border-violet-soft pt-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (!invalid) void run(() => propose(pool.address, recipient, units))
      }}
    >
      <MonoLabel>{t.pool.propose}</MonoLabel>
      <div className="grid grid-cols-2 gap-2.5">
        <div className="flex flex-col gap-1">
          <MonoLabel>{t.pool.amount}</MonoLabel>
          <NumberField label={t.pool.amount} value={amount} onChange={setAmount} unit="USDC" min={0} step={0.5} surface="bg-canvas" />
        </div>
        <label className="flex flex-col gap-1">
          <MonoLabel>{t.pool.recipient}</MonoLabel>
          <select
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
            className="h-[60px] rounded-[20px] bg-canvas px-4 font-semibold text-ink"
          >
            {pool.members.map((m) => (
              <option key={m} value={m}>
                {m === address ? t.common.you : shortAddress(m)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="m-0 text-xs text-ink-soft">{tooMuch ? t.pool.tooMuch : t.pool.available(usdc(available))}</p>
      <button
        type="submit"
        disabled={pending || invalid}
        className="flex min-h-[52px] items-center justify-center rounded-full bg-lime font-display text-xl font-extrabold text-on-accent disabled:opacity-60"
      >
        {t.pool.proposeSend(usdc(units))}
      </button>
      {note && (
        <p role="status" className="m-0 text-center text-xs text-ink-soft">
          {note}
        </p>
      )}
    </form>
  )
}
