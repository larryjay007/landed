import type { Role } from '../../actions'
import type { SentenceKey } from '../answers'
import type { Topic } from '../understanding'

/** The topics offered as buttons, in the order they are shown. They need no model. */
export const buttonTopics = ['what_now', 'money_safe', 'when_paid', 'short_delivery', 'not_counted_yet', 'who_does_what'] as const satisfies readonly Topic[]

/**
 * One language. A gap is written {money}, {qty}, {time}, {span}, {role} or {refunded}. The names of
 * the page's own buttons stay in English, because the page is in English.
 */
export interface Words {
  name: string
  /** For dates and lengths of time. Digits are always 0 to 9, to match the rest of the page. */
  locale: string
  rtl?: true
  /** Whether a speaker of the language has read these sentences. */
  readBySpeaker: boolean
  roles: Record<Role, string>
  questions: Record<(typeof buttonTopics)[number], string>
  sentences: Record<SentenceKey, string>
  ui: Record<'hello' | 'placeholder' | 'ask' | 'record' | 'reading' | 'privacy' | 'unchecked', string>
}
