#!/usr/bin/env bash
# Deploy Landed, a test token (TUSDC) and its faucet to Stellar TESTNET, and write the addresses
# to deployments/testnet.json.
#
# TUSDC is a test asset issued by this script. It is not USDC and not Circle's.
#
# Needs: Rust with the wasm32v1-none target, stellar-cli 30, python3, and internet access.
# No secrets are read from or written to this repository: the two keys it uses are created by
# stellar-cli in your own config folder and funded by the testnet friendbot.
#
# Usage:  bash scripts/deploy-testnet.sh
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

network=testnet
code=TUSDC
deployer=landed-deployer
# A new issuer each time: the faucet becomes the token's admin, so a token belongs to one deploy.
issuer="landed-issuer-$(date -u +%Y%m%d%H%M%S)"

step() { printf '\n== %s\n' "$*" >&2; }

if [ -n "$(git status --porcelain -- contracts Cargo.toml Cargo.lock)" ]; then
  echo "The contract sources have uncommitted changes. Commit first, so the deployed code can be" >&2
  echo "traced to a commit." >&2
  exit 1
fi
commit="$(git rev-parse HEAD)"

step "Building the contracts from $commit"
out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT
stellar contract build --out-dir "$out" >&2

step "Preparing testnet accounts"
if ! stellar keys address "$deployer" >/dev/null 2>&1; then
  stellar keys generate "$deployer" --network "$network" --fund >&2
fi
stellar keys generate "$issuer" --network "$network" --fund >&2
issuer_address="$(stellar keys address "$issuer")"

step "Deploying the $code token"
token="$(stellar contract asset deploy --asset "$code:$issuer_address" \
  --source-account "$deployer" --network "$network")"
echo "token  $token" >&2

step "Deploying the faucet"
faucet="$(stellar contract deploy --wasm "$out/faucet.wasm" \
  --source-account "$deployer" --network "$network" -- --token "$token")"
echo "faucet $faucet" >&2

step "Making the faucet the token's admin"
stellar contract invoke --id "$token" --source-account "$issuer" --network "$network" \
  -- set_admin --new_admin "$faucet" >&2

step "Deploying Landed"
landed="$(stellar contract deploy --wasm "$out/landed.wasm" \
  --source-account "$deployer" --network "$network")"
echo "landed $landed" >&2

step "Writing deployments/testnet.json"
mkdir -p deployments
LANDED="$landed" FAUCET="$faucet" TOKEN="$token" ISSUER="$issuer_address" CODE="$code" \
COMMIT="$commit" OUT="$out" python3 - <<'PY'
import datetime, hashlib, json, os

def wasm_hash(name):
    with open(os.path.join(os.environ["OUT"], name), "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()

doc = {
    "network": "testnet",
    "networkPassphrase": "Test SDF Network ; September 2015",
    "rpcUrl": "https://soroban-testnet.stellar.org",
    "deployedAt": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    "commit": os.environ["COMMIT"],
    "landed": {"contractId": os.environ["LANDED"], "wasmSha256": wasm_hash("landed.wasm")},
    "faucet": {"contractId": os.environ["FAUCET"], "wasmSha256": wasm_hash("faucet.wasm")},
    "token": {
        "contractId": os.environ["TOKEN"],
        "code": os.environ["CODE"],
        "issuer": os.environ["ISSUER"],
        "decimals": 7,
        "note": "A test asset for this demo. It is not USDC and not issued by Circle.",
    },
}
with open("deployments/testnet.json", "w", encoding="utf-8", newline="\n") as f:
    json.dump(doc, f, indent=2)
    f.write("\n")
PY
cat deployments/testnet.json
