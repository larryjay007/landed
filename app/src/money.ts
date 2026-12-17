/**
 * Amounts and quantities as the contract holds them: whole numbers of the smallest unit, in
 * bigint. Nothing here goes through a JavaScript number, so nothing is ever rounded by accident.
 */

/** The token has 7 decimals, like USDC on Stellar. */
const MONEY_DECIMALS = 7
/** Quantities are in thousandths of a unit. */
const QTY_DECIMALS = 3

function parse(text: string, decimals: number): bigint | null {
  const match = /^(\d*)(?:\.(\d*))?$/.exec(text.trim().replace(/,/g, ''))
  if (!match) return null
  const whole = match[1] ?? ''
  const fraction = match[2] ?? ''
  if (whole + fraction === '' || fraction.length > decimals) return null
  return BigInt(whole + fraction.padEnd(decimals, '0'))
}

function format(value: bigint, decimals: number): string {
  const digits = value.toString().padStart(decimals + 1, '0')
  const whole = digits.slice(0, -decimals).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  const fraction = digits.slice(-decimals).replace(/0+$/, '')
  return fraction ? `${whole}.${fraction}` : whole
}

export const parseMoney = (text: string) => parse(text, MONEY_DECIMALS)
export const parseQty = (text: string) => parse(text, QTY_DECIMALS)
export const formatMoney = (value: bigint) => format(value, MONEY_DECIMALS)
export const formatQty = (value: bigint) => format(value, QTY_DECIMALS)

/** What `qtyMilli` thousandths of a unit are worth at `price` per whole unit, rounded down. */
export const lineValue = (qtyMilli: bigint, price: bigint) => (qtyMilli * price) / 1000n
