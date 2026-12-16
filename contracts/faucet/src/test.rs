use super::{Error, Faucet, FaucetClient, CLAIM};
use soroban_sdk::{
    testutils::{Address as _, EnvTestConfig},
    token, Address, Env,
};

fn setup() -> (Env, FaucetClient<'static>, Address) {
    let env = Env::new_with_config(EnvTestConfig {
        capture_snapshot_at_drop: false,
    });
    env.mock_all_auths();
    let sac = env.register_stellar_asset_contract_v2(Address::generate(&env));
    let token = sac.address();
    let faucet = env.register(Faucet, (token.clone(),));
    token::StellarAssetClient::new(&env, &token).set_admin(&faucet);
    let client = FaucetClient::new(&env, &faucet);
    (env, client, token)
}

#[test]
fn a_claim_mints_the_fixed_amount() {
    let (env, faucet, token) = setup();
    let someone = Address::generate(&env);
    assert_eq!(faucet.claim(&someone), CLAIM);
    assert_eq!(token::Client::new(&env, &token).balance(&someone), CLAIM);
}

#[test]
fn an_address_gets_one_claim_only() {
    let (env, faucet, token) = setup();
    let someone = Address::generate(&env);
    faucet.claim(&someone);
    assert_eq!(faucet.try_claim(&someone), Err(Ok(Error::AlreadyClaimed)));
    assert_eq!(token::Client::new(&env, &token).balance(&someone), CLAIM);
}

#[test]
fn another_address_still_gets_its_claim() {
    let (env, faucet, token) = setup();
    let first = Address::generate(&env);
    let second = Address::generate(&env);
    faucet.claim(&first);
    faucet.claim(&second);
    assert_eq!(token::Client::new(&env, &token).balance(&second), CLAIM);
}

#[test]
fn a_claim_needs_the_claimant_to_sign() {
    let (env, faucet, _) = setup();
    let someone = Address::generate(&env);
    faucet.claim(&someone);
    assert!(env.auths().iter().any(|(who, _)| *who == someone));
}
