//! The money maths, kept free of Soroban types so it can be tested exhaustively.
//!
//! * A quantity is a whole number of thousandths of a unit ("milli-units"): 92.5 kg is `92_500`.
//! * A unit price is in the token's smallest units per WHOLE unit (USDC has 7 decimals, so 100 USDC
//!   is `1_000_000_000`).
//! * Every figure is a non-negative `i128`, and every operation is checked: an overflow is reported
//!   as `None`, never wrapped.
//!
//! Rounding happens once, on the running total of a line, never per receipt. Rounding each receipt
//! separately would lose money: two receipts of 0.5 unit at a price of 1 base unit pay 0 + 0 = 0,
//! while one receipt of 1 unit pays 1. See `per_receipt_rounding_would_lose_money` below.

/// Milli-units in one whole unit.
pub const MILLI: i128 = 1_000;

/// Largest quantity accepted in one figure: a billion whole units. Keeps every product far below
/// the `i128` limit.
pub const MAX_QTY: i128 = 1_000_000_000_000;

/// Largest unit price accepted: 10^18 token base units per whole unit.
pub const MAX_PRICE: i128 = 1_000_000_000_000_000_000;

/// What `qty_milli` units cost at `unit_price`, rounded down to a whole base unit.
///
/// `None` if either figure is negative or the product overflows.
pub fn value(qty_milli: i128, unit_price: i128) -> Option<i128> {
    if qty_milli < 0 || unit_price < 0 {
        return None;
    }
    qty_milli.checked_mul(unit_price).map(|v| v / MILLI)
}

/// What the supplier is owed for a line once `settled_milli` units are counted: the counted
/// quantity, capped at the ordered quantity, priced and rounded down once.
pub fn payable(settled_milli: i128, ordered_milli: i128, unit_price: i128) -> Option<i128> {
    value(settled_milli.min(ordered_milli), unit_price)
}

/// What is newly owed: `payable_now` less what was already paid. `None` if that would be negative,
/// which cannot happen while quantities only grow.
pub fn owed_now(payable_now: i128, paid_before: i128) -> Option<i128> {
    let owed = payable_now.checked_sub(paid_before)?;
    if owed < 0 {
        None
    } else {
        Some(owed)
    }
}

/// A share of an amount in basis points (3000 is 30%), rounded down. `None` if the amount is
/// negative, the share is more than the whole, or the calculation overflows.
pub fn share(amount: i128, bps: u32) -> Option<i128> {
    if amount < 0 || bps > 10_000 {
        return None;
    }
    amount.checked_mul(i128::from(bps)).map(|v| v / 10_000)
}

#[cfg(test)]
mod tests {
    use super::*;
    use proptest::prelude::*;

    /// 1 USDC in base units (7 decimals).
    const USDC: i128 = 10_000_000;

    #[test]
    fn the_worked_example_from_the_readme() {
        // 100 bags ordered at 100 USDC each: 10,000 USDC locked.
        let price = 100 * USDC;
        assert_eq!(value(100_000, price), Some(10_000 * USDC));
        // 92 bags arrive: 9,200 USDC is owed.
        assert_eq!(payable(92_000, 100_000, price), Some(9_200 * USDC));
    }

    #[test]
    fn fractions_of_a_unit_are_priced_exactly() {
        // 92.5 kg at 3 USDC per kg = 277.5 USDC.
        assert_eq!(value(92_500, 3 * USDC), Some(2_775_000_000));
    }

    #[test]
    fn rounding_goes_down_by_less_than_one_base_unit() {
        assert_eq!(value(1, 1), Some(0)); // 0.001 unit at 1 base unit per unit
        assert_eq!(value(999, 1), Some(0));
        assert_eq!(value(1_000, 1), Some(1));
        assert_eq!(value(1_999, 1), Some(1));
        assert_eq!(value(2_500, 3), Some(7)); // 7.5 floors to 7
    }

    #[test]
    fn delivering_more_than_ordered_pays_only_the_ordered_quantity() {
        let price = 100 * USDC;
        assert_eq!(payable(105_000, 100_000, price), Some(10_000 * USDC));
        assert_eq!(payable(100_000, 100_000, price), Some(10_000 * USDC));
    }

    #[test]
    fn nothing_arrived_means_nothing_owed() {
        assert_eq!(payable(0, 100_000, 100 * USDC), Some(0));
    }

    #[test]
    fn negative_inputs_and_overflow_are_refused() {
        assert_eq!(value(-1, 5), None);
        assert_eq!(value(5, -1), None);
        assert_eq!(value(i128::MAX, 2), None);
        assert_eq!(owed_now(5, 6), None);
        assert_eq!(owed_now(6, 6), Some(0));
        assert_eq!(owed_now(i128::MIN, 1), None);
    }

    #[test]
    fn the_largest_accepted_figures_do_not_overflow() {
        assert!(value(MAX_QTY, MAX_PRICE).is_some());
    }

    #[test]
    fn per_receipt_rounding_would_lose_money() {
        // Two receipts of half a unit at 1 base unit per unit.
        let per_receipt = value(500, 1).unwrap() + value(500, 1).unwrap();
        let cumulative = payable(1_000, 1_000, 1).unwrap();
        assert_eq!(per_receipt, 0);
        assert_eq!(cumulative, 1);
    }

    proptest! {
        #![proptest_config(ProptestConfig::with_cases(10_000))]

        /// However the deliveries are split, the supplier is paid exactly what one single delivery
        /// of the same total would pay, and never receives a negative or repeated payment.
        #[test]
        fn splitting_deliveries_never_changes_the_total_paid(
            ordered in 1..=MAX_QTY,
            price in 1..=MAX_PRICE,
            parts in proptest::collection::vec(1..=MAX_QTY / 40, 1..30),
        ) {
            let mut settled: i128 = 0;
            let mut paid: i128 = 0;
            let mut last_total = 0;
            for part in &parts {
                settled += part;
                let owed_total = payable(settled, ordered, price).unwrap();
                let delta = owed_now(owed_total, paid).unwrap();
                prop_assert!(delta >= 0);
                paid += delta;
                prop_assert_eq!(paid, owed_total);
                prop_assert!(paid >= last_total); // never goes down
                last_total = paid;
            }
            prop_assert_eq!(paid, payable(settled, ordered, price).unwrap());
        }

        /// The supplier is never owed more than the full order is worth.
        #[test]
        fn never_more_than_the_order_is_worth(
            ordered in 1..=MAX_QTY,
            settled in 0..=MAX_QTY,
            price in 1..=MAX_PRICE,
        ) {
            let owed = payable(settled, ordered, price).unwrap();
            prop_assert!(owed <= value(ordered, price).unwrap());
            prop_assert!(owed >= 0);
        }

        /// The result is exactly the rounded-down product: no rounding error beyond one base unit.
        #[test]
        fn the_value_is_within_one_base_unit_of_the_exact_product(
            qty in 0..=MAX_QTY,
            price in 0..=MAX_PRICE,
        ) {
            let v = value(qty, price).unwrap();
            // v * 1000 <= qty * price < (v + 1) * 1000
            prop_assert!(v * MILLI <= qty * price);
            prop_assert!(qty * price < (v + 1) * MILLI);
        }

        /// A line that was delivered in full is worth exactly its ordered value.
        #[test]
        fn full_delivery_pays_exactly_the_ordered_value(
            ordered in 1..=MAX_QTY,
            extra in 0..=MAX_QTY,
            price in 1..=MAX_PRICE,
        ) {
            prop_assert_eq!(
                payable(ordered + extra, ordered, price),
                value(ordered, price)
            );
        }
    }
}
