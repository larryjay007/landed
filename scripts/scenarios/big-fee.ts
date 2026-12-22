/**
 * Sending a contract call whose fee does not fit an ordinary transaction.
 *
 * A transaction's fee field is 32 bits (about 429 XLM). The resource fee inside a contract transaction and the fee
 * of a fee-bump are 64 bits. So the inner transaction offers a token fee and declares the real resource fee, and a
 * fee-bump pays it.
 */
import { BASE_FEE, Keypair, Networks, Transaction, TransactionBuilder, xdr } from '@stellar/stellar-sdk'

export const xlm = (stroops: bigint) => (Number(stroops) / 1e7).toLocaleString('en-US', { maximumFractionDigits: 1 })

/** `inner`, declaring `resourceFee`, signed by `source` and wrapped in a fee-bump paid by `payer`. */
export function paidByFeeBump(inner: Transaction, resourceFee: bigint, source: Keypair, payer: Keypair) {
  const envelope = xdr.TransactionEnvelope.fromXDR(inner.toXDR(), 'base64')
  const tx = envelope.v1().tx()
  tx.fee(Number(BASE_FEE))
  tx.ext().sorobanData().resourceFee(new xdr.Int64(resourceFee))
  const rebuilt = new Transaction(envelope.toXDR('base64'), Networks.TESTNET)
  rebuilt.sign(source)
  const bump = TransactionBuilder.buildFeeBumpTransaction(payer, BASE_FEE, rebuilt, Networks.TESTNET)
  bump.sign(payer)
  return bump
}
