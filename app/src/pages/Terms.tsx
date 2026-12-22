/** Who is on the order and what each side agreed to. A supplier should read this before accepting. */
import { useState } from 'react'
import type { Order } from '../bindings/landed'
import { tokenCode } from '../chain'
import { roleNames, roles } from '../demo'
import { formatMoney } from '../money'
import { buyerCountsOwnGoods, shortAddress, span } from '../terms'

const when = (seconds: bigint) => new Date(Number(seconds) * 1000).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })

export function Terms({ order, me, open }: { order: Order; me: string; open: boolean }) {
  const [copied, setCopied] = useState(false)
  return (
    <section className="terms">
      {buyerCountsOwnGoods(order) && (
        <p className="warning">
          <b>The buyer is also the store keeper.</b> The supplier is trusting the buyer’s own count. Do not accept unless
          you trust the buyer.
        </p>
      )}
      <details open={open}>
        <summary>Who is on this order, and the time limits</summary>
        <dl>
          {roles.map((role) => (
            <div key={role}>
              <dt>{roleNames[role]}</dt>
              <dd>
                <a href={`https://stellar.expert/explorer/testnet/account/${order[role]}`} target="_blank" rel="noreferrer" title={order[role]}>
                  {shortAddress(order[role])}
                </a>
                {order[role] === me && ' (you)'}
              </dd>
            </div>
          ))}
          <div>
            <dt>Supplier must accept by</dt>
            <dd>{when(order.accept_by)}</dd>
          </div>
          <div>
            <dt>Goods must be counted by</dt>
            <dd>{when(order.deadline)}</dd>
          </div>
          <div>
            <dt>Time to dispute a count</dt>
            <dd>{span(Number(order.dispute_window))}</dd>
          </div>
          <div>
            <dt>Time for the arbiter</dt>
            <dd>{span(Number(order.ruling_window))}</dd>
          </div>
          <div>
            <dt>Paid on accepting</dt>
            <dd>
              {formatMoney(order.advance)} {tokenCode}
            </dd>
          </div>
        </dl>
      </details>
      <button
        type="button"
        className="button"
        onClick={() => void navigator.clipboard.writeText(location.href).then(() => setCopied(true))}
      >
        {copied ? 'Link copied' : 'Copy the link to this order'}
      </button>
    </section>
  )
}
