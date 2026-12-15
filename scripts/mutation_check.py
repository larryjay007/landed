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
