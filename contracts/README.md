# Pusaka contracts

| Chain | ID | Contracts | RPC |
| --- | ---: | --- | --- |
| Reactive Lasna | 5318007 | `PusakaReactive` | `https://lasna-rpc.rnk.dev/` |
| Base Sepolia | 84532 | `PusakaRegistry`, `PusakaPlan` | `https://sepolia.base.org` |
| Unichain Sepolia | 1301 | `SatelliteFactory`, `SatelliteVault` | `https://sepolia.unichain.org` |

`src/` contains the vaults, registry, share strategies, and Reactive router. `test/` uses the actual system and proxy addresses with mocked code. `script/` contains the deployment and ABI export commands.

## Build and test

From the repository root, initialize the pinned dependencies and enter the Foundry project.

```sh
git submodule update --init
cd contracts
forge build
forge test
node script/export-abis.mjs
```

The five files in `abi/` contain JSON arrays. The share tests include all 24 reference faraid cases through `PusakaRegistry.previewDistribution`.

## Deploy

Export `DEPLOYER_PRIVATE_KEY`, `LASNA_RPC_URL`, `BASE_SEPOLIA_RPC_URL`, and `UNICHAIN_SEPOLIA_RPC_URL` in the shell. `LASNA_ENDOWMENT` is optional and expressed in wei. Its default is 0.3 lREACT. The scripts default to WETH at `0x4200000000000000000000000000000000000006` on each destination chain. Set `BASE_PROOF_TOKENS` and `UNICHAIN_PROOF_TOKENS` to comma-separated overrides of up to three addresses per chain. Use the same Unichain token list in both factory deployments.

Run each command from `contracts/`. These commands run simulations. When deploying, add `--broadcast` and export the printed addresses after each successful deployment.

```sh
forge script script/Deploy.s.sol:DeployLasna --rpc-url "$LASNA_RPC_URL"
export REACTIVE_ADDRESS="PASTE_LASNA_CONTRACT_ADDRESS"

forge script script/Deploy.s.sol:DeployBase --rpc-url "$BASE_SEPOLIA_RPC_URL"
export REGISTRY_ADDRESS="PASTE_BASE_REGISTRY_ADDRESS"

forge script script/Deploy.s.sol:DeployUnichain --rpc-url "$UNICHAIN_SEPOLIA_RPC_URL"
forge script script/Deploy.s.sol:BindBaseRegistry --rpc-url "$LASNA_RPC_URL"
```

Deploying Lasna first supplies the immutable callback sender for both destination factories. Binding the Base registry is a one-time call by the Reactive deployer. Complete it before creating plans. Configure the app with the three printed contract addresses. Individual vault addresses come from `PlanRegistered` on Base and `VaultCreated` on Unichain.

## Set up a plan

1. On Base, call `previewDistribution(shares)` to validate the split and compute its hash. `strategy` is 0 for equal, 1 for custom, and 2 for faraid. Custom shares are in WAD and must sum to `1e18`. Faraid relation values 0–5 are husband, wife, son, daughter, father, and mother. Use a zero recipient and share for an empty bequest.
2. For a satellite, choose a fresh `bytes32 salt`. With the same owner account on Unichain, call `createVault(salt, shares, tokens)` with zero ETH. Read the address and hash from `VaultCreated`. Use the same split, including heir order, in both calls.
3. On Base, call `createPlan(config, salt, satellite)`. Use the zero satellite address for a Base-only plan. The config includes the share config, three distinct witnesses, both periods in seconds, and up to two allowlisted asset tokens. The registry requires at least 60 seconds each for inactivity and review and reverts with `InvalidPeriods()` for shorter values. Check that Base and Unichain agree on `owner()`, `planId()`, and `distributionHash()` before depositing assets into the satellite.
4. Fund each callback recipient and verify `watchedPlan(owner)` on Lasna before relying on automatic monitoring. Send ETH to a vault, or use ERC-20 `approve` followed by `depositToken`.

The vaults store the exact split. WAD values from `previewDistribution` express the heirs’ proportions of the post-bequest remainder. `distribution()` returns the exact rational weights and scale, and `previewPayout(balance)` returns amounts in base units. The bequest is allocated first, then heirs receive the remainder with whole-unit rounding assigned to the last heir. All share strategies cap the bequest at one third. An heir's effective share must be at least one basis point of the estate.

The satellite accepts only the Unichain proxy and the expected Reactive sender. Each cross-chain callback also checks the immutable plan ID `keccak256(abi.encode(owner, salt))` and the distribution hash. The owner authorizes a satellite withdrawal through `requestSatelliteWithdrawal(token, amount)` while the Base plan is Active. A successful Base distribution releases payment to the heirs on Unichain. Cancelling the Base plan releases the satellite for local owner withdrawals.

## Fund callbacks

React transactions consume lREACT. Top up the Reactive contract balance by sending lREACT, or credit its reserves at the Lasna system contract, `0x8888888888888888888888888888888888888888`, using `depositTo(reactiveAddress)`. `coverDebt()` uses the contract balance to settle outstanding debt. The deployer can withdraw surplus from that balance once all monitored plans are closed.

Each destination vault has its own fee account at its proxy. Call `fundCallbacks()` with destination-chain ETH, or call `depositTo(vaultAddress)` on the proxy. The Base proxy is `0x476F44b11F5C942c58f4c8E3d0300E5710743585`. The Unichain proxy is `0x775c9B990ADe401060B78D0e98684eEf8d2466C1`. Read `reserves(vaultAddress)` and `debt(vaultAddress)` on the proxy before a demo. Fees can draw on the vault's ETH balance when reserves run out. Keep fee reserves funded to protect estate balances and deferred ETH allocations.

The router subscribes to one cron at a time, using Cron1000 for distant deadlines and Cron100 within 20 minutes of the next scheduled action. It matches the Lasna cron emitter and active topic and schedules from timestamps. Lasna indexes the tick number. It unsubscribes when all plans are closed. Each tick processes at most three queue entries. The fixed 100,000 gas surcharge alone is 0.01 lREACT per delivered Lasna event at 100 gwei. Keep enough lREACT for both the cron and monitored transfers.

## App reads, actions, and timeline

| Contract | Calls | Events |
| --- | --- | --- |
| Registry | `latestPlan`, `plans`, `proofTokens`, `previewDistribution`, `createPlan` | `PlanRegistered` |
| Plan | `summary`, `distribution`, `previewPayout`, `vaultTokens`, `witnesses`, `checkIn`, `confirmWitness`, `triggerPublic`, `finalizePublic`, `cancel`, `withdraw`, `requestSatelliteWithdrawal`, `depositToken`, `fundCallbacks` | `PlanCreated`, `Heartbeat`, `WitnessConfirmed`, `ClaimOpened`, `ClaimCancelled`, `Distributed`, `AssetPaid`, `PlanCancelled` |
| Reactive | `watchedPlan`, `watches`, `activeCron`, `retrySatellite` | `HeartbeatQueued`, `CallbackQueued`, `CronChanged` |
| Satellite factory | `createVault`, `vaults`, `proofTokens` | `VaultCreated` |
| Satellite vault | `status`, `distribution`, `previewPayout`, `depositToken`, `fundCallbacks`, `withdraw` | `SatelliteDistributed`, `SatelliteReleased`, `SatelliteWithdrawal`, `AssetPaid` |

Plan status values are 1 Active, 2 Triggered, 3 Distributed, and 4 Cancelled. Claim reasons are 1 inactivity and 2 witnesses. In `Heartbeat`, a zero origin chain identifies an owner action. Both `Heartbeat` and `HeartbeatQueued` include the proof transaction hash for token activity. Join those to the Lasna transaction, use `CallbackQueued` to identify the requested selector and chain, and take destination transaction hashes from the corresponding lifecycle receipts.

## Delivery behavior

- Positive outgoing allowlisted ERC-20 transfers count as proof of life, including authorized spending through `transferFrom`. Use the check-in button for activity that only sends plain ETH.
- Lasna coalesces active proofs within one minute. Additional observed transfers still postpone its inactivity check. The first proof observed during a claim can bypass the throttle. The Base callback must arrive inside the review window to cancel a claim.
- Base checks its timestamps and revision before changing state. A missed lifecycle event can be recovered by the scheduled `syncPlan` callback. The Lasna deployer can call `repairSubscriptions` after a system subscription failure.
- Anyone can call `triggerPublic()` on an active Base plan once inactivity expires and `finalizePublic()` on a triggered plan once review ends. Both calls emit the same lifecycle events as the Reactive callbacks and leave state untouched when called early or repeated. Lasna uses the Base distribution event to close the watch and request the linked payout. Anyone can call `retrySatellite(plan)` after Lasna records the plan's terminal state and the destination fee debt is cleared. The satellite applies the authenticated payout or release only while pending.
- Push transfers that fail are recorded by `AssetPaid` with `deferred = true`. The recipient can call `withdrawDeferred(token, to)`. Vault tokens should have standard ERC-20 balance and transfer behavior.
- Vault addresses hold the estate. An EIP-7702 version would make the delegated owner address the billed recipient. It requires testing separate fee reserves, proxy delivery to delegated accounts, and delegation changes.

The Omni library supplies both callback guards and the fee payer. Its `ISystemContract` handles subscription changes directly from `react()` and requests `CallbackConfiguration_V_1_0` callbacks. Reactive injects the Lasna contract address into the first payload argument. [Omni library](https://github.com/Reactive-Network/reactive-lib-omni/tree/3ade0dcf1d27e67e5783ef807e73a1b9e0c0cce8) · [Reactive contracts](https://dev.reactive.network/reactive-contracts) · [Callback contracts](https://dev.reactive.network/callback-contracts) · [Fees and gas limits](https://dev.reactive.network/economy)
