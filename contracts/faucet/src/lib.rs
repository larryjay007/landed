#![no_std]
//! A faucet for the demo's test dollars (TUSDC) on testnet.
//!
//! It is the admin of the test token, so it can mint, and it gives each address one fixed claim.
//! That is all it does. It exists so a visitor to the demo can get test money with no human step
//! and no secret key in this repository. It has no place on mainnet.

use soroban_sdk::{contract, contracterror, contractimpl, contracttype, token, Address, Env};

#[cfg(test)]
mod test;

/// What one claim gives: 100,000 TUSDC (the token has 7 decimals).
pub const CLAIM: i128 = 100_000 * 10_000_000;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// This address has already had its claim.
    AlreadyClaimed = 1,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Token,
    Claimed(Address),
}

#[contract]
pub struct Faucet;

#[contractimpl]
impl Faucet {
    pub fn __constructor(env: Env, token: Address) {
        env.storage().instance().set(&DataKey::Token, &token);
    }

    /// Mint the fixed claim to `to`, once per address. `to` signs. Returns the amount.
    pub fn claim(env: Env, to: Address) -> Result<i128, Error> {
        to.require_auth();
        let key = DataKey::Claimed(to.clone());
        if env.storage().persistent().has(&key) {
            return Err(Error::AlreadyClaimed);
        }
        env.storage().persistent().set(&key, &true);
        env.storage()
            .persistent()
            .extend_ttl(&key, 100_000, 500_000);
        env.storage().instance().extend_ttl(100_000, 500_000);

        let token: Address = env.storage().instance().get(&DataKey::Token).unwrap();
        token::StellarAssetClient::new(&env, &token).mint(&to, &CLAIM);
        Ok(CLAIM)
    }
}
