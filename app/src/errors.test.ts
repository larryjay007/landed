import { xdr } from '@stellar/stellar-sdk'
import { describe, expect, it } from 'vitest'
import deployment from '../../deployments/testnet.json'
import { Errors as faucetErrors } from './bindings/faucet'
import { Errors as landedErrors } from './bindings/landed'
import { readable, refusals, refusingContract, tokenRefusal } from './errors'
import recorded from './fixtures/refused-calls.json'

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

// Real refusals recorded from testnet: the token's numbers and the contract's numbers overlap.
const events = (name: keyof typeof recorded) => recorded[name].events.map((e) => xdr.DiagnosticEvent.fromXDR(e, 'base64'))
const explain = (name: keyof typeof recorded) => tokenRefusal(recorded[name].error, events(name), deployment.landed.contractId)

describe('who refused a call', () => {
  it('reads the token’s 10 as not enough money, not as a passed deadline', () => {
    expect(recorded.tokenNoMoney.error).toContain('#10')
    expect(refusingContract(events('tokenNoMoney'))).toBe(deployment.token.contractId)
    expect(explain('tokenNoMoney')).toContain('not enough test dollars')
  })

  it('reads the token’s 13 as an account that cannot hold the test dollar', () => {
    expect(explain('tokenNoTrustline')).toContain('cannot hold the test dollar')
  })

  it('leaves the contract’s own refusals to their names', () => {
    expect(refusingContract(events('ownBadRoles'))).not.toBe(deployment.token.contractId)
    expect(explain('ownBadRoles')).toBeNull()
  })

  it('has words for every error the contract and the faucet can return', () => {
    const names = [...Object.values(landedErrors), ...Object.values(faucetErrors)].map((e) => e.message)
    expect(names.length).toBe(30)
    expect(names.filter((name) => !refusals[name])).toEqual([])
  })
})
