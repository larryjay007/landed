import { useCallback, useEffect, useRef, useState } from 'react'
import { type Action, type Role, actionsFor, nextStep, settleableAt, someArrived } from '../actions'
import {
  type HistoryEntry,
  type OrderData,
  chainNow,
  contractCalls,
  loadHistory,
  loadOrder,
  signerFor,
  tokenCode,
  tokenId,
  txLink,
} from '../chain'
import { Clerk } from '../clerk/Clerk'
import { useFinishing } from '../clerk/useFinishing'
import { loadCast, roleJobs, roleNames, roles } from '../demo'
import { formatMoney, formatQty, parseQty } from '../money'
import { readable } from '../errors'
import { useWalletAddress, walletSigner } from '../wallet'
import { Terms } from './Terms'
import { Connect, ConnectedAs, Prepare, useAccount } from './Wallet'

/**
 * A ledger closes about every five seconds, so a button that opens at time T is shown a few
 * seconds after T. That way the transaction lands in a ledger where it is allowed.
 */
const LEDGER_MARGIN = 6

function useNow() {
  const [now, setNow] = useState(chainNow)
  useEffect(() => {
    const timer = setInterval(() => setNow(chainNow()), 1000)
    return () => clearInterval(timer)
  }, [])
  return Math.floor(now) - LEDGER_MARGIN
}

function duration(seconds: number) {
  const s = Math.max(0, Math.ceil(seconds))
  if (s >= 2 * 86400) return `${Math.floor(s / 86400)} days`
  if (s >= 2 * 3600) return `${Math.floor(s / 3600)} hours`
  if (s >= 60) return `${Math.floor(s / 60)} min ${s % 60} s`
  return `${s} s`
}

/** What is still locked: neither owed to the supplier nor returned to the buyer. */
const heldFor = (order: OrderData['order']) => order.funded - order.paid - order.refunded

export function OrderPage({ id }: { id: number }) {
  const [data, setData] = useState<OrderData | null>(null)
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [role, setRole] = useState<Role>('buyer')
  const now = useNow()
  const cast = useRef(loadCast()).current
  const me = useWalletAddress()
  const [account] = useAccount(me)
  const step = data ? nextStep(data.view, data.receiptViews, now, `${formatMoney(heldFor(data.order))} ${tokenCode}`) : null

  // Whenever it becomes someone else's turn, the visitor becomes that person. They can still tap
  // another name; that choice holds until the order moves on.
  const turn = step ? `${step.role}: ${step.text}` : ''
  // A wallet only ever becomes a role it actually holds on this order.
  const holds = (r: Role) => !!data && !!me && data.order[r] === me
  useEffect(() => {
    if (step) setRole(step.role)
  }, [turn, me])

  const refresh = useCallback(async () => {
    try {
      setData(await loadOrder(id))
      setLoadError('')
    } catch (e) {
      setLoadError(readable(e))
      return
    }
    // Not awaited: history is extra and slower to read, and buttons should not wait for it.
    loadHistory(id).then(setHistory, () => {})
  }, [id])

  useEffect(() => {
    void refresh()
    const timer = setInterval(() => void refresh(), 8000)
    return () => clearInterval(timer)
  }, [refresh])

  // The page only knows the test dollar, and so does the clerk.
  const finishing = useFinishing(id, data?.order.token === tokenId ? data : null, now, refresh)

  if (!data)
    return (
      <div className="card narrow">
        {loadError ? (
          <>
            <p className="error">{loadError}</p>
            <button className="button" onClick={() => void refresh()}>
              Try again
            </button>
          </>
        ) : (
          <p className="muted">Reading order {id} from Stellar testnet…</p>
        )}
      </div>
    )

  const { order, view, receipts, receiptViews } = data

  // The contract takes any token, and anyone can send a link. This app only knows the test dollar,
  // so for any other token it shows no amounts and no buttons rather than mislabel them.
  if (order.token !== tokenId)
    return (
      <div className="card narrow">
        <p className="eyebrow">Order {id}</p>
        <h1>This order does not use the test dollar</h1>
        <p className="warning">
          <b>Do not ship goods against it.</b> It locks a different token, which may be worth nothing. This page only
          handles {tokenCode}, so it shows no amounts and offers no buttons.
        </p>
        <p>
          <a href={`https://stellar.expert/explorer/testnet/contract/${order.token}`} target="_blank" rel="noreferrer">
            See the token it uses
          </a>
        </p>
      </div>
    )

  // Either this browser's demo accounts made the order, and the visitor plays all four; or the
  // visitor's wallet is one or more of the four, and gets only those.
  const demo = !!cast && roles.every((r) => cast[r].publicKey() === order[r])
  const myRoles = demo ? roles : roles.filter(holds)
  const shown = myRoles.includes(role) ? role : myRoles[0]
  const actions = shown ? actionsFor(shown, view, receiptViews, now) : []
  // A wallet supplier cannot be paid until their account can hold the token.
  const notReady = !demo && (!account?.funded || (shown === 'supplier' && !account.holdsToken))
  const held = heldFor(order)
  const collected = order.paid - order.unpaid

  async function run(action: Action, qty: bigint | null) {
    if (!shown) return
    const key = demo ? signerFor(cast![shown]) : walletSigner(me)
    setBusy(true)
    setError('')
    try {
      switch (action.kind) {
        case 'accept':
        case 'cancel':
        case 'reclaim':
        case 'collect':
          await contractCalls[action.kind](key, id)
          break
        case 'record':
        case 'claim':
          await contractCalls[action.kind](key, id, action.line, qty!)
          break
        case 'answer':
        case 'rule':
          await contractCalls[action.kind](key, id, action.receipt, qty!)
          break
        case 'dispute':
        case 'settle':
          await contractCalls[action.kind](key, id, action.receipt)
          break
      }
    } catch (e) {
      setError(readable(e))
    }
    await refresh()
    setBusy(false)
  }

  return (
    <div className="order">
      <div className="order-head">
        <div>
          <p className="eyebrow">Order {id}</p>
          <h1>{order.lines.map((line) => line.label).join(', ')}</h1>
        </div>
        <span className={`status ${view.status.toLowerCase()}`}>
          {{ Funded: 'Waiting for the supplier', Accepted: 'In progress', Closed: 'Finished', Cancelled: 'Cancelled' }[view.status]}
        </span>
      </div>

      <TimeLeft data={data} now={now + LEDGER_MARGIN} />

      <div className="money">
        <Figure label="Locked for this order" value={order.funded} />
        <Figure label="Still locked" value={held} tone="held" />
        <Figure label="Supplier has received" value={collected} tone="good" note={order.unpaid > 0n ? `${formatMoney(order.unpaid)} more waiting to be collected` : undefined} />
        <Figure label="Buyer got back" value={order.refunded} tone="back" />
      </div>

      {order.lines.map((line, index) => {
        const percent = Number(((line.qty_settled < line.qty_ordered ? line.qty_settled : line.qty_ordered) * 1000n) / line.qty_ordered) / 10
        return (
          <div className="line" key={index}>
            <div className="line-text">
              <span>
                {order.lines.length > 1 && `${line.label}: `}
                <b>{formatQty(line.qty_settled)}</b> of {formatQty(line.qty_ordered)} counted and final
              </span>
              <span>
                {formatMoney(line.unit_price)} {tokenCode} each
              </span>
            </div>
            <div className="bar">
              <i style={{ width: `${percent}%` }} />
            </div>
          </div>
        )
      })}

      {step && (
        <div className="next">
          <p>
            {finishing ? 'The clerk is finishing this step now. You do not have to press anything.' : step.text}
            {step.waitUntil !== undefined && step.waitUntil > now && (
              <b className="countdown"> {duration(step.waitUntil - now)}</b>
            )}
          </p>
        </div>
      )}
      {!step && view.status === 'Closed' && (
        <div className="next done">
          <p>This order is finished. Every amount above is read from the contract.</p>
          <a className="button" href={!demo && me ? '#/wallet' : '#/try'}>
            Place another
          </a>
        </div>
      )}

      {shown ? (
        <section className="panel">
          <div className="tabs" role="tablist" aria-label="Who you are">
            {myRoles.map((r) => (
              <button key={r} role="tab" aria-selected={r === shown} className={r === shown ? 'on' : ''} onClick={() => { setRole(r); setError('') }}>
                {roleNames[r]}
              </button>
            ))}
          </div>
          <div className="todo">
            <p className="who">
              You are the <b>{roleNames[shown].toLowerCase()}</b>
              {demo ? ' now. Tap a name above to be someone else.' : ' on this order.'}
              <small>
                The {roleNames[shown].toLowerCase()} {roleJobs[shown]}
              </small>
            </p>
            {!demo && <Prepare holds={shown === 'supplier' || shown === 'buyer'} />}
            {actions.length === 0 && (
              <p className="muted">
                Nothing for you to do right now.
                {step && step.waitUntil === undefined && step.role !== shown && ` It is the ${roleNames[step.role].toLowerCase()}’s turn.`}
              </p>
            )}
            {actions.map((action) => (
              <ActionCard key={JSON.stringify(action)} action={action} data={data} role={shown} demo={demo} busy={busy || notReady || (finishing && (action.kind === 'settle' || action.kind === 'collect'))} run={run} />
            ))}
            {busy && <p className="muted working">{demo ? '' : 'Confirm in your wallet. '}Waiting for Stellar. This takes about five seconds…</p>}
            {error && <p className="error">{error}</p>}
          </div>
        </section>
      ) : me ? (
        <p className="muted watching">
          Your wallet is not one of the four accounts on this order, so there is nothing to press. Switch the account in
          your wallet, or <a href="#/wallet">place your own</a>.
        </p>
      ) : (
        <section className="card">
          <Connect why="Are you the buyer, supplier, store keeper or arbiter of this order? Connect your wallet to act." />
        </section>
      )}
      {!demo && <ConnectedAs />}

      <Clerk data={data} now={now} role={shown ?? null} busy={busy || notReady} run={run} />

      <Terms order={order} me={me} open={!demo && view.status === 'Funded'} />

      {receiptViews.length > 0 && (
        <section>
          <h2>Counts</h2>
          <ul className="counts">
            {receiptViews.map((r) => {
              const raw = receipts[r.number]!
              const at = settleableAt(view, r)
              return (
                <li key={r.number}>
                  <span>
                    {order.lines.length > 1 && `${order.lines[r.line]!.label}: `}
                    {r.state === 'Claimed' && <>Supplier says <b>{formatQty(raw.qty_claimed)}</b> were delivered</>}
                    {r.state === 'Pending' && <>Store keeper counted <b>{formatQty(raw.qty_counted)}</b></>}
                    {r.state === 'Disputed' && <>Store keeper counted <b>{formatQty(raw.qty_counted)}</b>, and it is disputed</>}
                    {r.state === 'Settled' && <><b>{formatQty(raw.qty_final)}</b> arrived{raw.qty_final !== raw.qty_counted && ` (the count was ${formatQty(raw.qty_counted)})`}</>}
                  </span>
                  <span className={`chip ${r.state.toLowerCase()}`}>
                    {r.state === 'Settled' ? 'Final' : at !== null && at > now ? `${duration(at - now)} left` : 'Ready to settle'}
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {history.length > 0 && (
        <section>
          <h2>What happened, recorded on Stellar</h2>
          <ol className="history">
            {history.map((event) => (
              <li key={event.id}>
                <time>{new Date(event.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</time>
                <span>{describe(event)}</span>
                <a href={txLink(event.tx)} target="_blank" rel="noreferrer">
                  {event.tx.slice(0, 8)}
                </a>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  )
}

/** The clock that matters now: first the time to accept, then the time to deliver what is still missing. */
function TimeLeft({ data, now }: { data: OrderData; now: number }) {
  const { order, view, receiptViews } = data
  if (view.status === 'Funded')
    return (
      <p className="timer">
        {view.acceptBy > now ? (
          <>
            Time left for the supplier to accept: <b>{duration(view.acceptBy - now)}</b>
          </>
        ) : (
          'The supplier did not accept in time.'
        )}
      </p>
    )
  if (view.status !== 'Accepted') return null
  if (view.deadline <= now) return <p className="timer">The time to deliver is over.</p>
  const [only] = order.lines
  const missing = order.lines.length === 1 && only!.qty_ordered > only!.qty_settled ? `the other ${formatQty(only!.qty_ordered - only!.qty_settled)}` : 'the rest'
  return (
    <p className="timer">
      Time left to deliver{someArrived(receiptViews) && ` ${missing}`}: <b>{duration(view.deadline - now)}</b>
    </p>
  )
}

function Figure({ label, value, tone, note }: { label: string; value: bigint; tone?: string; note?: string }) {
  return (
    <div className={`figure ${tone ?? ''}`}>
      <span>{label}</span>
      <strong>{formatMoney(value)}</strong>
      <small>{note ?? tokenCode}</small>
    </div>
  )
}

function ActionCard({ action, data, role, demo, busy, run }: { action: Action; data: OrderData; role: Role; demo: boolean; busy: boolean; run: (a: Action, qty: bigint | null) => void }) {
  const [text, setText] = useState('')
  const qty = parseQty(text)
  const receipt = 'receipt' in action ? data.receipts[action.receipt]! : null
  // With several items on an order, every button has to say which one it is about.
  const item = 'line' in action && data.order.lines.length > 1 ? `: ${data.order.lines[action.line]!.label}` : ''

  const simple = (title: string, detail: string, button: string) => (
    <div className="act">
      <div>
        <h3>{title + item}</h3>
        <p>{detail}</p>
      </div>
      <button className="button primary" disabled={busy} onClick={() => run(action, null)}>
        {button}
      </button>
    </div>
  )

  const withQty = (title: string, detail: string, button: string, zeroOk: boolean, backup = false) => (
    <form
      className="act"
      onSubmit={(e) => {
        e.preventDefault()
        if (qty !== null && (zeroOk || qty > 0n)) {
          run(action, qty)
          setText('')
        }
      }}
    >
      <div>
        <h3>{title + item}</h3>
        <p>{detail}</p>
        <input inputMode="decimal" placeholder="How many?" aria-label="How many?" value={text} onChange={(e) => setText(e.target.value)} />
      </div>
      <button className={backup ? 'button' : 'button primary'} disabled={busy || qty === null || (!zeroOk && qty === 0n)}>
        {button}
      </button>
    </form>
  )

  switch (action.kind) {
    case 'accept':
      return simple('Accept this order', data.order.advance > 0n ? `You agree to the terms and are paid ${formatMoney(data.order.advance)} ${tokenCode} now. The rest is owed as goods arrive.` : 'You agree to the terms. From then the buyer cannot cancel, so ship only after you accept, and deliver before the deadline.', 'Accept')
    case 'cancel':
      return simple('Cancel this order', 'The supplier has not accepted yet, so you can take all of it back.', 'Cancel order')
    case 'reclaim':
      return simple('Take back the rest', `The deadline has passed. ${formatMoney(data.order.funded - data.order.paid - data.order.refunded)} ${tokenCode} was for goods that did not arrive.`, 'Take it back')
    case 'collect':
      return simple('Collect your money', `${formatMoney(data.order.unpaid)} ${tokenCode} is yours and waiting for you.`, 'Collect')
    case 'record':
      return withQty('Count what arrived', `Count only what is in front of you and in good condition.${demo ? ' Try 92.' : ''}`, 'Record the count', false)
    case 'claim':
      return withQty('I delivered, and nobody counted it', 'Only if you need it. Normally the store keeper counts first, so give them time. If they have not, say how many you delivered and they will be asked to confirm. You are not paid on your word alone.', 'Claim delivery', false, true)
    case 'answer':
      return withQty('The supplier says they delivered', `They say ${formatQty(receipt!.qty_claimed)}. How many did you actually receive? Enter 0 if nothing came.`, 'Answer', true)
    case 'rule':
      return withQty('Decide how many arrived', receipt!.state.tag === 'Claimed' ? `The supplier says ${formatQty(receipt!.qty_claimed)}. The store keeper did not answer. You set the quantity, and the contract does the maths.` : `The store keeper counted ${formatQty(receipt!.qty_counted)}. You set the quantity, and the contract does the maths.`, 'Decide', true)
    case 'dispute':
      return simple(role === 'buyer' ? 'That count is too high' : 'That count is too low', `The store keeper counted ${formatQty(receipt!.qty_counted)}. If that is wrong, send it to the arbiter before the time runs out.`, 'Dispute it')
    case 'settle':
      return simple('Settle this count', settleReason(receipt!), 'Settle')
  }
}

/** Why a count can be made final now, by anyone. */
function settleReason(receipt: OrderData['receipts'][number]): string {
  const counted = formatQty(receipt.qty_counted)
  switch (receipt.state.tag) {
    case 'Claimed':
      return 'Nobody confirmed this delivery in time, so nothing is owed for it. Anyone can close it.'
    case 'Disputed':
      return `The arbiter did not decide in time, so the store keeper’s count of ${counted} stands. Anyone can make it final, and then the supplier is owed for it.`
    default:
      return `Nobody disputed the count of ${counted} in time, so it stands. Anyone can make it final, and then the supplier is owed for it.`
  }
}

function describe(event: HistoryEntry): string {
  const d = event.data
  const q = (v: unknown) => formatQty(v as bigint)
  const m = (v: unknown) => `${formatMoney(v as bigint)} ${tokenCode}`
  switch (event.name) {
    case 'order_created':
      return `Buyer locked ${m(d.total)}`
    case 'order_accepted':
      return 'Supplier accepted'
    case 'order_cancelled':
      return `Buyer cancelled and got ${m(d.refunded)} back`
    case 'receipt_recorded':
      return `Store keeper counted ${q(d.qty)}`
    case 'delivery_claimed':
      return `Supplier says ${q(d.qty)} were delivered`
    case 'claim_answered':
      return `Store keeper answered: ${q(d.qty)} arrived`
    case 'claim_lapsed':
      return 'Nobody confirmed the delivery, so nothing is owed for it'
    case 'receipt_disputed':
      return 'The count was disputed'
    case 'receipt_settled':
      return `The count of ${q(d.qty_final)} became final`
    case 'receipt_ruled':
      return `Arbiter decided that ${q(d.qty_final)} arrived`
    case 'ruling_lapsed':
      return `Arbiter did not answer in time, so the count of ${q(d.qty_final)} stands`
    case 'payment_waiting':
      return `${m(d.amount)} became the supplier’s to collect`
    case 'released':
      return `${m(d.amount)} paid to the supplier`
    case 'refunded':
      return `${m(d.amount)} returned to the buyer`
    case 'order_closed':
      return 'Order finished'
    default:
      return event.name.replace(/_/g, ' ')
  }
}
