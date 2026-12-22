import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Account, Contract, Keypair, Networks, SorobanDataBuilder, TransactionBuilder } from '@stellar/stellar-sdk'
import { paidByFeeBump, xlm } from './big-fee.ts'

/** More than the 4,294,967,295 stroops a transaction's own fee field can hold. */
const HUGE = 250_000_000_000n

test('a resource fee too big for a transaction is declared inside and paid by the fee-bump', () => {
  const source = Keypair.random()
  const payer = Keypair.random()
  const contract = new Contract('CCMW6J2TGCJF35T6GPYU5MEOZNLWP2I2X6ABYCWBH65LBB4A7S7IJ5P3')
  const data = new SorobanDataBuilder().setReadOnly([contract.getFootprint()]).build()
  const inner = new TransactionBuilder(new Account(source.publicKey(), '1'), { fee: '100', networkPassphrase: Networks.TESTNET })
    .addOperation(contract.call('version'))
    .setSorobanData(data)
    .setTimeout(60)
    .build()

  const bump = paidByFeeBump(inner, HUGE, source, payer)

  const signed = bump.innerTransaction
  assert.equal(signed.fee, '100')
  assert.equal(signed.toEnvelope().v1().tx().ext().sorobanData().resourceFee().toString(), HUGE.toString())
  assert.equal(signed.signatures.length, 1)
  assert.ok(BigInt(bump.fee) >= HUGE, `the fee-bump offers ${bump.fee}`)
  assert.equal(bump.feeSource, payer.publicKey())
  assert.equal(bump.signatures.length, 1)
})

test('stroops are shown as XLM', () => {
  assert.equal(xlm(229_204_685_805n), '22,920.5')
})
