import recorded from '../../../deployments/scenarios.json'
import { txLink } from '../chain'
import { roleJobs, roleNames, roles } from '../demo'

const figure = (whole: string) => Number(whole).toLocaleString('en-US')

export function Home() {
  return (
    <div className="home">
      <section className="hero">
        <h1>Pay your supplier for what actually arrives.</h1>
        <p className="lead">
          Lock the money for an order. When the goods come, someone you both trust counts them. Your supplier is owed
          that count, and you get the rest back.
        </p>
        <p className="muted">
          For importers paying suppliers abroad in dollar stablecoins, and suppliers who want to see the money before
          they ship goods.
        </p>
        <div className="example" aria-label="An example order">
          <div>
            <span>You order</span>
            <strong>100 panels</strong>
            <small>10,000 locked</small>
          </div>
          <div>
            <span>They deliver</span>
            <strong>92 panels</strong>
            <small>8 never came</small>
          </div>
          <div className="good">
            <span>Supplier gets</span>
            <strong>9,200</strong>
            <small>92 × 100</small>
          </div>
          <div className="back">
            <span>You get back</span>
            <strong>800</strong>
            <small>8 × 100</small>
          </div>
        </div>
        <div className="actions">
          <a className="button primary" href="#/try">
            Try the demo
          </a>
          <a className="button" href="#/wallet">
            Use your own wallet
          </a>
          <span className="hint">
            The demo signs with test accounts, so it needs no wallet: one person plays all four, in about five minutes.
            With your own wallet, four people use their own accounts. Test money only.
          </span>
        </div>
      </section>

      <section>
        <h2>Who does what</h2>
        <ul className="people">
          {roles.map((role) => (
            <li key={role}>
              The <b>{roleNames[role].toLowerCase()}</b> {roleJobs[role]}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>Ten orders that already ran</h2>
        <p className="muted">
          Real transactions on Stellar testnet, including the awkward cases. Open a step to see it on the explorer.
        </p>
        <ul className="scenarios">
          {recorded.scenarios.map((s) => (
            <li key={s.id}>
              <details>
                <summary>
                  <span className="title">{s.title}</span>
                  <span className="split">
                    supplier {figure(s.supplierReceived)} · buyer back {figure(s.buyerGotBack)}
                  </span>
                </summary>
                <ol>
                  {s.steps.map((step) => (
                    <li key={step.tx}>
                      {step.what}{' '}
                      <a href={txLink(step.tx)} target="_blank" rel="noreferrer">
                        {step.tx.slice(0, 8)}
                      </a>
                    </li>
                  ))}
                </ol>
              </details>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>What it does not do</h2>
        <p className="muted">
          It cannot see the goods. It enforces the count that the agreed store keeper records, with time for either side
          to dispute it. It is a testnet prototype and has not been audited.
        </p>
      </section>
    </div>
  )
}
