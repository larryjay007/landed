/** Placing an order with your own wallet, for real people on their own devices. */
import { type FormEvent, useState } from 'react'
import { createOrder, tokenCode } from '../chain'
import { readable } from '../errors'
import { formatMoney } from '../money'
import { type Timing, buyerCountsOwnGoods, partiesProblem, readLine, span, walletTimings } from '../terms'
import { useWalletAddress, walletSigner } from '../wallet'
import { Connect, ConnectedAs, Prepare, useAccount } from './Wallet'

export function WalletOrder() {
  const me = useWalletAddress()
  const [account] = useAccount(me)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const [label, setLabel] = useState('')
  const [qtyText, setQtyText] = useState('')
  const [priceText, setPriceText] = useState('')
  const [supplier, setSupplier] = useState('')
  const [receiver, setReceiver] = useState('')
  const [arbiter, setArbiter] = useState('')
  const [advanceBps, setAdvanceBps] = useState(0)
  const [timing, setTiming] = useState<Timing>('local')

  if (!me)
    return (
      <div className="card narrow">
        <h1>Use your own wallet</h1>
        <Connect why="Place an order as the buyer. Your supplier, store keeper and arbiter then open its link with their own wallets." />
      </div>
    )

  const parties = { buyer: me, supplier: supplier.trim(), receiver: receiver.trim(), arbiter: arbiter.trim() }
  const { qty, price, total, problem: lineProblem } = readLine(label, qtyText, priceText)
  const t = walletTimings[timing]

  const problem = lineProblem || partiesProblem(parties)

  const ready = !!account?.funded && account.holdsToken && total !== null && account.balance >= total

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (problem || !ready || !qty || !price) return
    setError('')
    setBusy(true)
    try {
      const id = await createOrder(
        walletSigner(me),
        { ...parties, label: label.trim(), qty, price, advanceBps, ...t },
        1,
      )
      location.hash = `#/order/${id}`
    } catch (e) {
      setError(readable(e))
      setBusy(false)
    }
  }

  const address = (name: string, value: string, set: (v: string) => void, hint: string) => (
    <label>
      {name}
      <input value={value} onChange={(e) => set(e.target.value)} placeholder="G…" spellCheck={false} autoComplete="off" />
      <small>{hint}</small>
    </label>
  )

  return (
    <form className="card narrow" onSubmit={submit}>
      <h1>Place an order</h1>
      <p className="muted">You are the buyer. The money is locked from your wallet.</p>
      <ConnectedAs />
      <label>
        What are you buying?
        <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Solar panel, 550 W" />
        <small>Anyone can read this on the chain. Do not put anything private.</small>
      </label>
      <div className="pair">
        <label>
          How many?
          <input inputMode="decimal" value={qtyText} onChange={(e) => setQtyText(e.target.value)} />
        </label>
        <label>
          Price of one ({tokenCode})
          <input inputMode="decimal" value={priceText} onChange={(e) => setPriceText(e.target.value)} />
        </label>
      </div>
      {address('Supplier’s address', supplier, setSupplier, 'Who is paid for what arrives.')}
      {address('Store keeper’s address', receiver, setReceiver, 'Who counts the goods: a clearing agent or inspector both sides trust.')}
      {address('Arbiter’s address', arbiter, setArbiter, 'Decides how many arrived, only if you and the supplier disagree. Someone else you both trust.')}
      {buyerCountsOwnGoods(parties) && (
        <p className="warning">You are your own store keeper. Your supplier has to trust your count, and may refuse the order.</p>
      )}
      <label>
        Paid to the supplier up front, when they accept
        <select value={advanceBps} onChange={(e) => setAdvanceBps(Number(e.target.value))}>
          <option value={0}>Nothing</option>
          <option value={1000}>10%</option>
          <option value={3000}>30%</option>
          <option value={5000}>50%</option>
        </select>
      </label>
      <label>
        Time limits
        <select value={timing} onChange={(e) => setTiming(e.target.value as Timing)}>
          {Object.entries(walletTimings).map(([key, option]) => (
            <option key={key} value={key}>
              {option.name}
            </option>
          ))}
        </select>
        <small>
          {span(t.acceptIn)} to accept, {span(t.deadlineIn)} to deliver, {span(t.disputeWindow)} to dispute a count,{' '}
          {span(t.rulingWindow)} for the arbiter to decide. Goods counted after the deadline are not paid, so allow for delays.
        </small>
      </label>
      {problem ? (
        <p className="error">{problem}</p>
      ) : (
        <p className="total">
          You will lock <b>{formatMoney(total!)}</b> {tokenCode}
        </p>
      )}
      <Prepare holds spends={total ?? 0n} />
      <button className="button primary" disabled={busy || !!problem || !ready}>
        {busy ? 'Confirm in your wallet, then wait…' : 'Lock the money'}
      </button>
      {error && <p className="error">{error}</p>}
      <p className="fine">{tokenCode} is a test token with no value. Unaudited: never use real money.</p>
    </form>
  )
}
