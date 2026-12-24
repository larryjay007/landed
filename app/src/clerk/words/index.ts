/** Every language the clerk can answer in, and how a sentence gets its figures. */
import { formatMoney, formatQty } from '../../money'
import type { Say } from '../answers'
import { ar } from './ar'
import { en } from './en'
import { fr } from './fr'
import { pcm } from './pcm'
import type { Words } from './types'
import { yo } from './yo'
import { zh } from './zh'

export { buttonTopics, type Words } from './types'

/** To add one: copy `en.ts`, translate it, and list it here. The tests check nothing is missing. */
export const languages: Record<string, Words> = { en, fr, ar, zh, yo, pcm }

const digits = (words: Words) => `${words.locale}-u-nu-latn`

/** A moment as the reader's own clock shows it, to the second when it is less than an hour away. */
export function clockTime(words: Words, seconds: number, now: number): string {
  const near = Math.abs(seconds - now) < 3600
  const sameDay = new Date(seconds * 1000).toDateString() === new Date(now * 1000).toDateString()
  return new Intl.DateTimeFormat(digits(words), {
    ...(sameDay ? {} : { day: 'numeric', month: 'short' }),
    hour: '2-digit',
    minute: '2-digit',
    ...(near ? { second: '2-digit' } : {}),
    hourCycle: 'h23',
  }).format(seconds * 1000)
}

/** A length of time in the largest unit that states it exactly. */
export function lengthOfTime(words: Words, seconds: number): string {
  const [unit, size] = ([['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1]] as const).find(([, s]) => seconds % s === 0)!
  return new Intl.NumberFormat(digits(words), { style: 'unit', unit, unitDisplay: 'long' }).format(seconds / size)
}

// Keeps figures in reading order inside a right-to-left sentence.
const isolate = (words: Words, text: string) => (words.rtl ? `\u2068${text}\u2069` : text)

export function speak(words: Words, say: Say, token: string, now: number): string {
  const gaps: Record<string, string | undefined> = {
    money: say.money === undefined ? undefined : isolate(words, `${formatMoney(say.money)} ${token}`),
    refunded: say.refunded === undefined ? undefined : isolate(words, `${formatMoney(say.refunded)} ${token}`),
    qty: say.qty === undefined ? undefined : isolate(words, formatQty(say.qty)),
    time: say.time === undefined ? undefined : isolate(words, clockTime(words, say.time, now)),
    span: say.span === undefined ? undefined : lengthOfTime(words, say.span),
    role: say.role && words.roles[say.role],
  }
  return words.sentences[say.key].replace(/\{(\w+)\}/g, (gap, name: string) => {
    const value = gaps[name]
    // A sentence with a hole in it is worse than none.
    if (value === undefined) throw new Error(`${say.key} needs ${gap}`)
    return value
  })
}
