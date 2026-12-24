/** The clerk on the order page: ask about the order in your own language, or say how many arrived. */
import { useState } from 'react'
import { type Action, type Role, actionsFor } from '../actions'
import { type OrderData, tokenCode } from '../chain'
import { formatQty, parseQty } from '../money'
import { type Facts, type Report, answer, reportCount } from './answers'
import { clerkHasServer, understand } from './client'
import { MAX_MESSAGE, type Topic, goodCount } from './understanding'
import { type Words, buttonTopics, languages, speak } from './words'

const chosenKey = 'landed-clerk-language'

/** The language chosen before, else the browser's if there are words for it, else English. */
function firstLanguage(): string {
  const wanted = [localStorage.getItem(chosenKey), ...navigator.languages.map((l) => l.split('-')[0]!)]
  return wanted.find((l) => l && l in languages) ?? 'en'
}

function factsOf(data: OrderData, now: number): Facts {
  const { order, view, receipts, receiptViews } = data
  return {
    view,
    receipts: receiptViews,
    counted: receipts.map((r) => (r.state.tag === 'Claimed' ? r.qty_claimed : r.qty_counted)),
    held: order.funded - order.paid - order.refunded,
    paid: order.paid,
    refunded: order.refunded,
    advance: order.status.tag === 'Funded' ? 0n : order.advance,
    missing: order.lines[0]!.qty_ordered > order.lines[0]!.qty_settled ? order.lines[0]!.qty_ordered - order.lines[0]!.qty_settled : 0n,
    now,
  }
}

/** What was asked. The answer is worked out from the order as it is now, so it never goes out of date. */
interface Asked {
  text: string
  /** Null when the message could not be read. */
  topic: Topic | null
  /** How many arrived in good condition, when the message said so. */
  qty: bigint | null
  words: Words
  /** The counts there were when it was asked. */
  counts: string
}

interface Props {
  data: OrderData
  now: number
  /** Who is asking, or null for someone who is not on the order. */
  role: Role | null
  busy: boolean
  /** Signs and sends, exactly as the page's own buttons do. */
  run: (action: Action, qty: bigint) => Promise<void>
}

export function Clerk({ data, now, role, busy, run }: Props) {
  const [code, setCode] = useState(firstLanguage)
  const [text, setText] = useState('')
  const [reading, setReading] = useState(false)
  const [last, setLast] = useState<Asked | null>(null)
  const words = languages[code]!
  const counts = data.receiptViews.map((r) => r.state).join()

  function choose(language: string) {
    setCode(language)
    localStorage.setItem(chosenKey, language)
  }

  function report(asked: Asked): Report {
    if (asked.topic === null) return { says: [{ key: 'cannot_read' }], offer: null }
    const facts = factsOf(data, now)
    if (asked.topic !== 'report_count') return { says: answer(asked.topic, role, facts), offer: null }
    return reportCount(asked.qty, role, role ? actionsFor(role, data.view, data.receiptViews, now) : [], facts)
  }

  async function ask() {
    const message = text.trim()
    if (!message || reading) return
    setText('')
    // A number alone is a count. It needs no model.
    const alone = parseQty(message)
    if (alone !== null) return setLast({ text: message, topic: 'report_count', qty: alone, words, counts })
    setReading(true)
    const read = await understand(message)
    setReading(false)
    if (!read) return setLast({ text: message, topic: null, qty: null, words, counts })
    const using = languages[read.language] ?? words
    if (read.language in languages) choose(read.language)
    const good = goodCount(message, read)
    setLast({ text: message, topic: read.topic, qty: good === null ? null : parseQty(String(good)), words: using, counts })
  }

  // Once any count has changed, a number typed before it may already be recorded, so it is not offered again.
  const old = last?.topic === 'report_count' && last.counts !== counts
  const reply = last && !old ? report(last) : null
  const offer = reply?.offer

  return (
    <section className="clerk" lang={words.locale} dir={words.rtl ? 'rtl' : 'ltr'}>
      <div className="clerk-head">
        <h2>{words.ui.hello}</h2>
        <select aria-label="Language" value={code} onChange={(e) => { choose(e.target.value); setLast(null) }}>
          {Object.entries(languages).map(([key, language]) => (
            <option key={key} value={key}>
              {language.name}
            </option>
          ))}
        </select>
      </div>
      <div className="clerk-questions">
        {buttonTopics.map((topic) => (
          <button key={topic} type="button" onClick={() => setLast({ text: words.questions[topic], topic, qty: null, words, counts })}>
            {words.questions[topic]}
          </button>
        ))}
      </div>
      <div aria-live="polite">
        {reading && <p className="muted">{words.ui.reading}</p>}
        {last && reply && !reading && (
          <div className="clerk-answer" lang={last.words.locale} dir={last.words.rtl ? 'rtl' : 'ltr'}>
            <b dir="auto">{last.text}</b>
            {reply.says.map((say) => (
              <p key={say.key}>{speak(last.words, say, tokenCode, now)}</p>
            ))}
            {offer && (
              <button
                type="button"
                className="button primary"
                disabled={busy}
                onClick={() => {
                  setLast(null)
                  void run(offer.action, offer.qty)
                }}
              >
                {last.words.ui.record.replace('{qty}', formatQty(offer.qty))}
              </button>
            )}
          </div>
        )}
      </div>
      {clerkHasServer && (
        <form
          className="clerk-ask"
          onSubmit={(e) => {
            e.preventDefault()
            void ask()
          }}
        >
          <input dir="auto" maxLength={MAX_MESSAGE} placeholder={words.ui.placeholder} aria-label={words.ui.placeholder} value={text} onChange={(e) => setText(e.target.value)} />
          <button className="button" disabled={reading || !text.trim()}>
            {words.ui.ask}
          </button>
        </form>
      )}
      {clerkHasServer && <p className="fine">{words.ui.privacy}</p>}
      {!words.readBySpeaker && <p className="fine">{words.ui.unchecked}</p>}
    </section>
  )
}
