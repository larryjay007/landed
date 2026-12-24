import { type FormEvent, useState } from 'react'
import { createOrder, signerFor, tokenCode } from '../chain'
import { type Cast, forgetCast, loadCast, makeCast } from '../demo'
import { formatMoney } from '../money'
import { readable } from '../errors'
import { readLine } from '../terms'
import { useAccount } from './Wallet'

const timings = {
  demo: { name: 'Demo: minutes', deadlineIn: 240, disputeWindow: 60, rulingWindow: 120 },
  real: { name: 'Realistic: days', deadlineIn: 30 * 86400, disputeWindow: 3 * 86400, rulingWindow: 7 * 86400 },
}

export function NewOrder() {
  const [cast, setCast] = useState<Cast | null>(loadCast)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  const [label, setLabel] = useState('Solar panel, 550 W')
  const [qtyText, setQtyText] = useState('100')
  const [priceText, setPriceText] = useState('100')
  const [advanceBps, setAdvanceBps] = useState(0)
  const [timing, setTiming] = useState<keyof typeof timings>('demo')

  const [account] = useAccount(cast?.buyer.publicKey() ?? '')

  const line = readLine(label, qtyText, priceText)
  const { qty, price, total } = line

  let problem = line.problem
  if (!problem && account && total! > account.balance)
    problem = `The demo buyer has ${formatMoney(account.balance)} ${tokenCode} left. Lower the amount, or start over with new accounts.`

  async function setUp() {
    setError('')
    try {
      setCast(await makeCast(setBusy))
    } catch (e) {
      setError(readable(e))
    } finally {
      setBusy('')
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!cast || problem || !qty || !price) return
    setError('')
    setBusy('Locking the money on Stellar…')
    try {
      const t = timings[timing]
      const id = await createOrder(signerFor(cast.buyer), {
        buyer: cast.buyer.publicKey(),
        supplier: cast.supplier.publicKey(),
        receiver: cast.receiver.publicKey(),
        arbiter: cast.arbiter.publicKey(),
        label: label.trim(),
        qty,
        price,
        advanceBps,
        acceptIn: t.deadlineIn,
        deadlineIn: t.deadlineIn,
        disputeWindow: t.disputeWindow,
        rulingWindow: t.rulingWindow,
      })
      location.hash = `#/order/${id}`
    } catch (e) {
      setError(readable(e))
      setBusy('')
    }
  }

  if (!cast)
    return (
      <div className="card narrow">
        <h1>Try it</h1>
        <p>
          You will play all four people in an order: the <b>buyer</b>, the <b>supplier</b>, the <b>store keeper</b> who
          counts the goods, and an <b>arbiter</b> in case anyone disagrees.
        </p>
        <p className="muted">
          This makes four Stellar testnet accounts in your browser and gives the buyer test dollars. It takes about
          twenty seconds. In this demo the page signs for them, so you need no wallet. No real money.
        </p>
        <button className="button primary" onClick={setUp} disabled={!!busy}>
          {busy || 'Set it up'}
        </button>
        {error && <p className="error">{error}</p>}
        <p className="fine">
          Have a testnet wallet? <a href="#/wallet">Use your own wallet instead</a>.
        </p>
      </div>
    )

  return (
    <form className="card narrow" onSubmit={submit}>
      <h1>Place an order</h1>
      <p className="muted">You are the buyer. Change anything, or leave it as it is.</p>
      <label>
        What are you buying?
        <input value={label} onChange={(e) => setLabel(e.target.value)} />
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
        <select value={timing} onChange={(e) => setTiming(e.target.value as keyof typeof timings)}>
          {Object.entries(timings).map(([key, t]) => (
            <option key={key} value={key}>
              {t.name}
            </option>
          ))}
        </select>
        <small>
          {timing === 'demo'
            ? 'Delivery within 4 minutes, 1 minute to dispute a count, 2 minutes for the arbiter to decide. You can see the whole thing today.'
            : 'Delivery within 30 days, 3 days to dispute a count, 7 days for the arbiter to decide.'}
        </small>
      </label>
      {problem ? (
        <p className="error">{problem}</p>
      ) : (
        <p className="total">
          You will lock <b>{formatMoney(total!)}</b> {tokenCode}
        </p>
      )}
      <button className="button primary" disabled={!!busy || !!problem}>
        {busy || 'Lock the money'}
      </button>
      {error && <p className="error">{error}</p>}
      <p className="fine">
        {tokenCode} is a test token with no value.{' '}
        <button
          type="button"
          className="link"
          onClick={() => {
            forgetCast()
            setCast(null)
          }}
        >
          Start over with new accounts
        </button>
      </p>
    </form>
  )
}
