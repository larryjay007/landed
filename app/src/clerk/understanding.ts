/**
 * What the clerk takes from a typed message. The model fills this in and nothing else: it never
 * writes a sentence a person sees (docs/CLERK.md). Shared by the page and the clerk's server.
 */
export const topics = [
  'money_safe',
  'when_paid',
  'what_now',
  'short_delivery',
  'nothing_arrived',
  'report_count',
  'count_wrong',
  'not_counted_yet',
  'who_does_what',
  'test_money',
  'other',
] as const
export type Topic = (typeof topics)[number]

export interface Understanding {
  topic: Topic
  /** The message's language, as a two or three letter code. */
  language: string
  /** How many arrived, if the message says. */
  arrived: number | null
  /** How many of those, or besides those, were broken or refused. */
  bad: number | null
  /** Whether `bad` is part of `arrived`. Null when the message leaves it open. */
  badIncluded: boolean | null
}

export const MAX_MESSAGE = 300

const count = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null)

/** Checks an answer from outside. Anything unexpected is dropped, never guessed at. */
export function readUnderstanding(value: unknown): Understanding | null {
  if (typeof value !== 'object' || value === null) return null
  const v = value as Record<string, unknown>
  if (!topics.includes(v.topic as Topic)) return null
  return {
    topic: v.topic as Topic,
    language: typeof v.language === 'string' && /^[a-z]{2,3}$/.test(v.language) ? v.language : '',
    arrived: count(v.arrived),
    bad: count(v.bad),
    badIncluded: typeof v.badIncluded === 'boolean' ? v.badIncluded : null,
  }
}

/** The numbers written in digits in a message, whatever script the digits are in. */
export function numbersIn(message: string): number[] {
  const western = message.replace(/[٠-٩۰-۹०-९০-৯０-９]/g, (digit) => {
    const code = digit.codePointAt(0)!
    const zero = [0x0660, 0x06f0, 0x0966, 0x09e6, 0xff10].find((z) => code >= z && code <= z + 9)!
    return String(code - zero)
  })
  // "1,200" is one number; "92, 8" is two.
  return (western.replace(/(\d),(?=\d{3}(?!\d))/g, '$1').match(/\d+(?:\.\d+)?/g) ?? []).map(Number)
}

/**
 * How many arrived in good condition, or null when the message does not settle it. A person sees
 * this number on a button and signs it, but a doubtful one is asked about, not offered.
 */
export function goodCount(message: string, u: Understanding): number | null {
  if (u.arrived === null) return null
  const written = numbersIn(message)
  // If the message uses digits, the model's numbers must be among them.
  if (written.length > 0 && (!written.includes(u.arrived) || (u.bad && !written.includes(u.bad)))) return null
  if (u.bad && u.badIncluded === null) return null
  const good = u.bad && u.badIncluded ? u.arrived - u.bad : u.arrived
  return good > 0 ? good : null
}
