/**
 * The words a person sees when an action fails. The contract's own refusals are already worded in
 * chain.ts; this covers what the network or the SDK throws that would otherwise reach the screen raw.
 */
export function readable(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  // The testnet charges steeply for storage while its total data is over the network's target, and a
  // transaction's fee field holds only about 429 XLM. The SDK refuses to build anything dearer.
  if (message.includes('exceeds the maximum uint32')) {
    return (
      'Stellar’s test network is charging unusually high storage fees right now, so this could not be sent. ' +
      'Nothing was changed. Please try again later; the ten recorded orders on the home page can still be opened.'
    )
  }
  return message
}
