/** Connecting a wallet, and getting its account ready to take part in an order. */
import { useCallback, useEffect, useState } from 'react'
import { type Account, claimTestDollars, fundFromFriendbot, openTrustline, readAccount, tokenCode } from '../chain'
import { readable } from '../errors'
import { formatMoney } from '../money'
import { shortAddress } from '../terms'
import { connectWallet, useWalletAddress, walletSigner, walletSite } from '../wallet'

export function Connect({ why }: { why: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <div>
      <p>{why}</p>
      <p className="muted">
        You need the <a href={walletSite} target="_blank" rel="noreferrer">Varial wallet</a> (formerly Freighter), set
        to <b>Testnet</b>. No real money is used.
      </p>
      <button
        className="button primary"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          setError('')
          try {
            await connectWallet()
          } catch (e) {
            setError(readable(e))
          }
          setBusy(false)
        }}
      >
        {busy ? 'Waiting for your wallet…' : 'Connect wallet'}
      </button>
      {error && <p className="error">{error}</p>}
    </div>
  )
}

/** The connected account on testnet, refreshed every few seconds. */
export function useAccount(address: string): [Account | null, () => Promise<void>] {
  const [account, setAccount] = useState<{ of: string; found: Account } | null>(null)
  const refresh = useCallback(async () => {
    if (!address) return
    try {
      setAccount({ of: address, found: await readAccount(address) })
    } catch {
      // Keep what we had. The next tick tries again, and any action reports its own error.
    }
  }, [address])
  useEffect(() => {
    void refresh()
    const timer = setInterval(() => void refresh(), 8000)
    return () => clearInterval(timer)
  }, [refresh])
  return [account && account.of === address ? account.found : null, refresh]
}

/**
 * The next thing the account still needs, or nothing when it is ready. Everyone needs XLM for fees;
 * the buyer and the supplier must be able to hold the test dollar; the buyer needs some to lock.
 */
export function Prepare({ holds, spends }: { holds: boolean; spends?: bigint }) {
  const address = useWalletAddress()
  const [account, refresh] = useAccount(address)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!address || !account) return null

  let step: { say: string; button: string; run: () => Promise<void> } | null = null
  if (!account.funded)
    step = { say: 'This account does not exist on testnet yet. It needs test XLM to pay fees.', button: 'Get test XLM', run: () => fundFromFriendbot(address) }
  else if (holds && !account.holdsToken)
    step = { say: `Your account has to add the test dollar (${tokenCode}) before it can be paid.`, button: `Add ${tokenCode} to my wallet`, run: () => openTrustline(walletSigner(address)) }
  else if (spends !== undefined && account.balance < spends)
    step = { say: `You have ${formatMoney(account.balance)} ${tokenCode}, and this order needs ${formatMoney(spends)}.`, button: 'Get 100,000 test dollars', run: () => claimTestDollars(walletSigner(address)) }
  if (!step) return null

  return (
    <div className="prepare">
      <p>{step.say}</p>
      <button
        type="button"
        className="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          setError('')
          try {
            await step.run()
            await refresh()
          } catch (e) {
            setError(readable(e))
          }
          setBusy(false)
        }}
      >
        {busy ? 'Working…' : step.button}
      </button>
      {error && <p className="error">{error}</p>}
    </div>
  )
}

export function ConnectedAs() {
  const address = useWalletAddress()
  if (!address) return null
  return (
    <p className="fine">
      Your wallet: <code title={address}>{shortAddress(address)}</code>. To use another account, switch it in the wallet.
    </p>
  )
}
