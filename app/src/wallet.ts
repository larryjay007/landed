/**
 * The visitor's own wallet: Varial (called Freighter until October 2026). The app only needs its
 * address and its signature; the key never reaches this page. Design: docs/WALLET.md.
 */
import { useSyncExternalStore } from 'react'
import { WatchWalletChanges, getAddress, getNetwork, isConnected, requestAccess, signTransaction } from '@stellar/varial-sdk'
import deployment from '../../deployments/testnet.json'
import type { Signer } from './chain'

const { networkPassphrase } = deployment

export const walletSite = 'https://varialwallet.com'

interface WalletError {
  code?: number
  message?: string
}

/** The wallet's own words are for developers. Say what happened and that nothing was sent. */
export function walletProblem(error: WalletError): string {
  if (error.code === -4 || /reject|declin|denied/i.test(error.message ?? ''))
    return 'You said no in your wallet, so nothing was sent.'
  return `Your wallet could not do that, so nothing was sent. ${error.message ?? ''}`.trim()
}

async function address(ask: boolean): Promise<string> {
  const found = await (ask ? requestAccess() : getAddress())
  if (found.error) throw new Error(walletProblem(found.error))
  return found.address
}

async function onTestnet() {
  const network = await getNetwork()
  if (network.error) throw new Error(walletProblem(network.error))
  if (network.networkPassphrase !== networkPassphrase)
    throw new Error('Your wallet is on a different network. Switch it to Testnet, then try again.')
}

// ---- which account is connected, shared by every page -----------------------------------------

let connected = ''
const listeners = new Set<() => void>()
let watcher: WatchWalletChanges | undefined

function set(next: string) {
  if (next === connected) return
  connected = next
  listeners.forEach((listener) => listener())
}

function follow() {
  if (watcher) return
  watcher = new WatchWalletChanges(3000)
  watcher.watch(({ address: next }) => set(next))
}

export const useWalletAddress = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => connected,
  )

export async function connectWallet() {
  const found = await isConnected()
  if (!found.isConnected) throw new Error(`No wallet found. Install Varial from ${walletSite}, then reload this page.`)
  const mine = await address(true)
  if (!mine) throw new Error('Your wallet gave no address. Unlock it and try again.')
  await onTestnet()
  set(mine)
  follow()
}

/** On page load, pick up a wallet that already allowed this site. Never opens a pop-up. */
export async function reconnectWallet() {
  try {
    if (!(await isConnected()).isConnected) return
    const mine = await address(false)
    if (!mine) return
    set(mine)
    follow()
  } catch {
    // Not connected. The Connect button is there.
  }
}

/** A signer for the connected account. Checks, at the moment of signing, that it is still the one. */
export function walletSigner(expected: string): Signer {
  return {
    publicKey: expected,
    signTransaction: async (xdr) => {
      const now = await address(false)
      if (now !== expected) {
        set(now)
        throw new Error('Your wallet is now on a different account. Check the page and press again.')
      }
      await onTestnet()
      const signed = await signTransaction(xdr, { networkPassphrase, address: expected })
      if (signed.error) throw new Error(walletProblem(signed.error))
      if (signed.signerAddress && signed.signerAddress !== expected)
        throw new Error('Your wallet signed with a different account, so nothing was sent.')
      return { signedTxXdr: signed.signedTxXdr, signerAddress: expected }
    },
  }
}
