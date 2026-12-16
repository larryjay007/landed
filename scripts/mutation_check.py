#!/usr/bin/env python3
"""Mutation check: break one rule at a time and confirm the tests notice.

For each mutation below the script
  1. replaces one exact piece of source text with a deliberately wrong one,
  2. runs the contract's tests,
  3. restores the original file (always, even if something fails).

A mutation is KILLED when the tests fail (good: the tests guard that rule) and SURVIVED when the
tests still pass (bad: nothing checks that rule). The script exits with a non-zero status if any
mutation survives, so it can run in CI.

Usage:  python3 scripts/mutation_check.py            # all mutations
        python3 scripts/mutation_check.py rounding   # only mutations whose name contains "rounding"
"""
import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "contracts" / "landed" / "src"

# (file, name, text to find (must occur exactly once), wrong text to put in its place)
MUTATIONS = [
    (
        "math.rs",
        "rounding goes up instead of down",
        ".map(|v| v / MILLI)",
        ".map(|v| (v + MILLI - 1) / MILLI)",
    ),
    (
        "math.rs",
        "no cap at the ordered quantity",
        "value(settled_milli.min(ordered_milli), unit_price)",
        "value(settled_milli, unit_price)",
    ),
    (
        "math.rs",
        "a negative amount owed is accepted",
        "    if owed < 0 {\n        None",
        "    if false {\n        None",
    ),
    (
        "math.rs",
        "a negative price is accepted",
        "if qty_milli < 0 || unit_price < 0 {",
        "if qty_milli < 0 {",
    ),
    # --- the contract (lib.rs) ---
    (
        "lib.rs",
        "accept does not need the supplier's signature",
        "order.supplier.require_auth();\n        if order.status != Status::Funded {",
        "if order.status != Status::Funded {",
    ),
    (
        "lib.rs",
        "cancel does not need the buyer's signature",
        "order.buyer.require_auth();\n        if order.status != Status::Funded {",
        "if order.status != Status::Funded {",
    ),
    (
        "lib.rs",
        "recording a receipt does not need the receiver's signature",
        "evidence: Option<BytesN<32>>,\n    ) -> Result<u32, Error> {\n        let mut order = load_order(&env, order_id)?;\n        order.receiver.require_auth();\n",
        "evidence: Option<BytesN<32>>,\n    ) -> Result<u32, Error> {\n        let mut order = load_order(&env, order_id)?;\n",
    ),
    (
        "lib.rs",
        "a dispute does not need the signature of whoever raises it",
        "        by.require_auth();\n",
        "",
    ),
    (
        "lib.rs",
        "a ruling does not need the arbiter's signature",
        "        order.arbiter.require_auth();\n",
        "",
    ),
    (
        "lib.rs",
        "reclaim does not need the buyer's signature",
        "order.buyer.require_auth();\n        if order.status != Status::Accepted {",
        "if order.status != Status::Accepted {",
    ),
    (
        "lib.rs",
        "the dispute window closes one second late",
        "if now >= window_end(&order, &r)? {\n            return Err(Error::DisputeWindowClosed);",
        "if now > window_end(&order, &r)? {\n            return Err(Error::DisputeWindowClosed);",
    ),
    (
        "lib.rs",
        "settling is allowed while the window is still open",
        "if now < window_end(&order, &r)? {\n                    return Err(Error::DisputeWindowOpen);",
        "if now <= window_end(&order, &r)? {\n                    return Err(Error::DisputeWindowOpen);",
    ),
    (
        "lib.rs",
        "reclaim is allowed while the supplier can still claim a delivery",
        "if env.ledger().timestamp() <= claims_until(&order)? {",
        "if env.ledger().timestamp() <= order.deadline {",
    ),
    (
        "lib.rs",
        "receipts are refused on the deadline itself",
        "if now > order.deadline {",
        "if now >= order.deadline {",
    ),
    (
        "lib.rs",
        "accepting is refused on the accept-by second itself",
        "if env.ledger().timestamp() > order.accept_by {",
        "if env.ledger().timestamp() >= order.accept_by {",
    ),
    (
        "lib.rs",
        "a deadline equal to now is accepted",
        "if deadline <= now || deadline > latest {",
        "if deadline < now || deadline > latest {",
    ),
    (
        "lib.rs",
        "reclaim ignores receipts that are still open",
        "if order.open_receipts != 0 {",
        "if false {",
    ),
    (
        "lib.rs",
        "an order closes while receipts are still open",
        "order.open_receipts == 0 && order.paid == order.funded",
        "order.paid == order.funded",
    ),
    (
        "lib.rs",
        "the arbiter's ruling is ignored",
        "let qty_counted = r.qty_counted;",
        "let qty_counted = r.qty_counted;\n        let qty_final = qty_counted;",
    ),
    (
        "lib.rs",
        "a ruling is accepted on a receipt that is not disputed",
        "_ => return Err(Error::WrongReceiptState),",
        "_ => {}",
    ),
    (
        "lib.rs",
        "the 40-receipt limit is off by one",
        "if recorded >= MAX_RECEIPTS {",
        "if recorded > MAX_RECEIPTS {",
    ),
    (
        "lib.rs",
        "cancelling records no refund",
        "order.refunded = amount;",
        "order.refunded = 0;",
    ),
    (
        "lib.rs",
        "receipts are accepted before the supplier accepts the order",
        "evidence: Option<BytesN<32>>,\n    ) -> Result<u32, Error> {\n        let mut order = load_order(&env, order_id)?;\n        order.receiver.require_auth();\n        if order.status != Status::Accepted {",
        "evidence: Option<BytesN<32>>,\n    ) -> Result<u32, Error> {\n        let mut order = load_order(&env, order_id)?;\n        order.receiver.require_auth();\n        if false {",
    ),
    (
        "lib.rs",
        "the arbiter may also be the receiver",
        "\n            || arbiter == receiver",
        "",
    ),
    (
        "lib.rs",
        "a line worth nothing is accepted",
        "if value == 0 {",
        "if false {",
    ),
    # --- the advance ---
    (
        "math.rs",
        "the advance rounds up instead of down",
        ".map(|v| v / 10_000)",
        ".map(|v| (v + 9_999) / 10_000)",
    ),
    (
        "lib.rs",
        "deliveries do not pay off the advance",
        "math::owed_now(order.earned.max(order.paid), order.paid)",
        "math::owed_now(order.paid + newly, order.paid)",
    ),
    (
        "lib.rs",
        "the advance is not recorded as paid",
        "order.paid = order.advance;",
        "order.paid = 0;",
    ),
    (
        "lib.rs",
        "an advance above half the order is accepted",
        "if advance_bps > MAX_ADVANCE_BPS {",
        "if false {",
    ),
    (
        "lib.rs",
        "the accept-by time is not enforced",
        "if env.ledger().timestamp() > order.accept_by {",
        "if false {",
    ),
    (
        "lib.rs",
        "an accept-by time after the deadline is accepted",
        "accept_by <= now || accept_by > deadline",
        "accept_by <= now",
    ),
    # --- the arbiter's time limit ---
    (
        "lib.rs",
        "the arbiter can rule after their time is up",
        "if env.ledger().timestamp() >= ruling_end(&order, &r)? {",
        "if false {",
    ),
    (
        "lib.rs",
        "the arbiter's time ends one second late",
        "env.ledger().timestamp() >= ruling_end(&order, &r)?",
        "env.ledger().timestamp() > ruling_end(&order, &r)?",
    ),
    (
        "lib.rs",
        "a dispute can be settled before the arbiter's time is up",
        "ReceiptState::Disputed => {\n                if now < ruling_end(&order, &r)? {",
        "ReceiptState::Disputed => {\n                if false {",
    ),
    (
        "lib.rs",
        "a dispute does not record when it was raised",
        "        r.disputed_at = now;\n",
        "",
    ),
    (
        "lib.rs",
        "any ruling window is accepted",
        "if !(MIN_RULING_WINDOW..=MAX_RULING_WINDOW).contains(&ruling_window) {",
        "if false {",
    ),
    # --- who may dispute ---
    (
        "lib.rs",
        "anyone may dispute a count",
        "if by != order.supplier && by != order.buyer {",
        "if false {",
    ),
    (
        "lib.rs",
        "the buyer cannot dispute a count",
        "if by != order.supplier && by != order.buyer {",
        "if by != order.supplier {",
    ),
    # --- a delivery the receiver did not record ---
    (
        "lib.rs",
        "a claim does not need the supplier's signature",
        "order.supplier.require_auth();\n        if order.status != Status::Accepted {",
        "if order.status != Status::Accepted {",
    ),
    (
        "lib.rs",
        "an answer does not need the receiver's signature",
        "        order.receiver.require_auth();\n        if order.status != Status::Accepted {\n            return Err(Error::WrongStatus);\n        }\n        let mut r = ",
        "        if order.status != Status::Accepted {\n            return Err(Error::WrongStatus);\n        }\n        let mut r = ",
    ),
    (
        "lib.rs",
        "the receiver can answer after their time is up",
        "if now >= window_end(&order, &r)? {\n            return Err(Error::ResponseWindowClosed);",
        "if false {\n            return Err(Error::ResponseWindowClosed);",
    ),
    (
        "lib.rs",
        "the arbiter can rule while the receiver can still answer",
        "if env.ledger().timestamp() < window_end(&order, &r)? {\n                    return Err(Error::ResponseWindowOpen);",
        "if false {\n                    return Err(Error::ResponseWindowOpen);",
    ),
    (
        "lib.rs",
        "the arbiter's time on a claim starts when the claim is made",
        "        window_end(order, receipt)?\n    } else {",
        "        receipt.recorded_at\n    } else {",
    ),
    (
        "lib.rs",
        "an unanswered claim can be settled before the arbiter's time is up",
        "return Err(Error::ResponseWindowOpen);\n                }\n                if now < ruling_end(&order, &r)? {",
        "return Err(Error::ResponseWindowOpen);\n                }\n                if false {",
    ),
    (
        "lib.rs",
        "a count can be recorded on a line with an open claim",
        "if on_line.claim_open {\n            // The claim",
        "if false {\n            // The claim",
    ),
    (
        "lib.rs",
        "a line takes two claims at once",
        "if on_line.claim_open {\n            return Err(Error::ClaimOpen);",
        "if false {\n            return Err(Error::ClaimOpen);",
    ),
    (
        "lib.rs",
        "answering a claim does not free the line",
        "        on_line.claim_open = false;\n",
        "",
    ),
    (
        "lib.rs",
        "settling any count frees a claimed line",
        "if was_claim {",
        "if true {",
    ),
    (
        "lib.rs",
        "claims are unlimited",
        "if order.claim_count >= MAX_CLAIMS {",
        "if false {",
    ),
    (
        "lib.rs",
        "claims use up the receiver's room",
        ".checked_sub(order.claim_count)",
        ".checked_sub(0)",
    ),
    (
        "lib.rs",
        "a claim is refused on its last second",
        "if now > claims_until(&order)? {",
        "if now >= claims_until(&order)? {",
    ),
    (
        "lib.rs",
        "claims never close",
        "if now > claims_until(&order)? {",
        "if false {",
    ),
    # --- a supplier who cannot be paid right now ---
    (
        "lib.rs",
        "a payment that cannot be sent is forgotten",
        "        order.unpaid = order.unpaid.checked_add(owed).ok_or(Error::Overflow)?;\n",
        "",
    ),
    (
        "lib.rs",
        "a payment is tried without asking whether the supplier can hold the token",
        "if !matches!(token::Client::new(env, token).try_balance(to), Ok(Ok(_))) {",
        "if false {",
    ),
    (
        "lib.rs",
        "a payment is tried without asking whether the supplier is frozen",
        "        Ok(Ok(false))\n    )\n}",
        "        Ok(Ok(true)) if false\n    )\n}",
    ),
    (
        "lib.rs",
        "waiting money can be withdrawn twice",
        "        order.unpaid = 0;\n",
        "",
    ),
    (
        "lib.rs",
        "payment is per receipt instead of cumulative on the line",
        "math::payable(line.qty_settled, line.qty_ordered, line.unit_price)",
        "math::payable(qty_final, line.qty_ordered, line.unit_price)",
    ),
]


def compiles() -> bool:
    """True if the code and its tests build. A mutation that does not build proves nothing."""
    result = subprocess.run(
        ["cargo", "test", "--lib", "--no-run", "--quiet"],
        cwd=ROOT,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    return result.returncode == 0


def run_tests() -> bool:
    """True if the tests pass."""
    result = subprocess.run(
        ["cargo", "test", "--lib", "--quiet"],
        cwd=ROOT,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    return result.returncode == 0


def main() -> int:
    only = sys.argv[1] if len(sys.argv) > 1 else ""
    chosen = [m for m in MUTATIONS if only in m[1]]
    if not chosen:
        print(f"no mutation name contains {only!r}")
        return 2

    print("baseline: running the tests on the unchanged code ...", flush=True)
    if not run_tests():
        print("the tests already fail without any mutation; fix that first")
        return 2

    survived = []
    for filename, name, find, replace in chosen:
        path = SRC / filename
        original = path.read_text(encoding="utf-8")
        if original.count(find) != 1:
            print(f"SKIPPED  {name}: expected the text exactly once, found {original.count(find)}")
            survived.append(name)
            continue
        try:
            path.write_text(original.replace(find, replace), encoding="utf-8", newline="\n")
            if not compiles():
                print(f"BROKEN   {name}: the mutated code does not build, so this proves nothing")
                survived.append(name)
                continue
            killed = not run_tests()
        finally:
            path.write_text(original, encoding="utf-8", newline="\n")
        print(f"{'KILLED  ' if killed else 'SURVIVED'} {name}", flush=True)
        if not killed:
            survived.append(name)

    print()
    if survived:
        print(f"{len(survived)} mutation(s) not caught: {survived}")
        return 1
    print(f"all {len(chosen)} mutations were caught by the tests")
    return 0


if __name__ == "__main__":
    sys.exit(main())
