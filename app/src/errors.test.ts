import { describe, expect, it } from 'vitest'
import { readable } from './errors'

describe('what a person is told when something fails', () => {
  it('explains a fee too big for a transaction instead of showing the number', () => {
    const fromSdk = new Error(
      'Total fee (baseFee * operations + resourceFee) exceeds the maximum uint32 value (4294967295). Got 229204685805.',
    )
    expect(readable(fromSdk)).toBe(
      'Stellar’s test network is charging unusually high storage fees right now, so this could not be sent. ' +
        'Nothing was changed. Please try again later; the ten recorded orders on the home page can still be opened.',
    )
  })

  it('passes other messages through unchanged', () => {
    expect(readable(new Error('The deadline for this has passed.'))).toBe('The deadline for this has passed.')
    expect(readable('plain text')).toBe('plain text')
  })
})
