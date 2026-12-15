#![no_std]
//! Landed: lock tokens for an order and pay the supplier for exactly what arrived.
//!
//! This crate is built up step by step, each step with tests. So far it holds the exact money
//! maths; the order logic follows.

#[cfg(test)]
extern crate std;

pub mod math;

use soroban_sdk::{contract, contractimpl};

#[contract]
pub struct Landed;

#[contractimpl]
impl Landed {
    /// The contract's version, so a tool can tell which build it is talking to.
    pub fn version() -> u32 {
        1
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::Env;

    #[test]
    fn reports_its_version() {
        let env = Env::default();
        let id = env.register(Landed, ());
        let client = LandedClient::new(&env, &id);
        assert_eq!(client.version(), 1);
    }
}
