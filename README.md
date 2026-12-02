# Pusaka

**Your inheritance plan, set once and run by Reactive.** Fund a vault on Base Sepolia and optionally a linked vault on
Unichain Sepolia. When your waiting period expires, Reactive opens a claim and pays heirs from the funded vaults
after a review period you can stop. Heirs receive their shares directly.

*Pusaka* is Indonesian for "heirloom".

Built for the [Reactive Omni Buildathon](https://dorahacks.io/hackathon/reactive-omni-buildathon), Set It and
Forget It track.

| | |
|---|---|
| **Demo video** | [Watch the judge demo](Preparation/demo-video.mp4) · 1 min 37 sec |
| **Demo replay** | [Open the judge replay](https://astrorehan.github.io/pusaka-reactive/#/demo) · [Read-only recorded plan](https://astrorehan.github.io/pusaka-reactive/#/plan/0xBC931643090Aa895F718DA18637C36180619CEA8) |
| **Public repository** | [github.com/astrorehan/pusaka-reactive](https://github.com/astrorehan/pusaka-reactive) |
| **Official deadline** | 5 Dec 2026, 20:00 UTC (6 Dec 2026, 03:00 WIB) |
| **Web app** | [Open the testnet app](https://astrorehan.github.io/pusaka-reactive/) or [run locally](#run-the-app) |
| **Deployed contracts** | [below](#deployed-contracts) |
| **On-chain loops** | [below](#the-reactive-loops) |

## Why

If nobody has your keys when you die, your crypto is gone for good. If somebody has them, they can take everything
today. Dead man's switches exist, but they all need someone to keep poking them: a keeper bot, a server, or an heir
who knows the contract exists and has gas to call it. And most people's assets are spread over more than one chain.

Inheritance is the purest set-it-and-forget-it problem. The one event that matters is the owner **not** doing
anything, and the owner is by definition not around when it happens. So the plan has to run itself.

## How it works

1. **Write the plan once.** Heirs and how to split: **equal**, **your own shares**, or a **template** (Islamic
   faraid is the first one). Choose three trusted contacts, a waiting time and a review period. You can also link
   a vault on Unichain Sepolia. Fund the vaults you want included in the plan.
2. **Use your wallet as usual.** Outgoing transfers of allowlisted tokens on either supported chain restart the
   waiting time.
3. **A claim opens** when the waiting time passes in silence, or sooner when two of your three contacts confirm.
4. **The review period.** Check in to cancel the claim. A qualifying token transfer also cancels it when the
   callback arrives before review ends.
5. **Heirs get paid.** When the review ends, the Base vault pays every heir their share. Reactive then requests
   the same split from the linked Unichain vault, if configured.

Steps 2 to 5 are driven by Reactive. Heirs need no gas and no app.

## The reactive loops

| Loop | Origin event | Reactive (Lasna) | Callback | Tx hashes |
|---|---|---|---|---|
| Proof of life | `Transfer(from = owner)` of an allowlisted token, Base Sepolia or Unichain Sepolia | `PusakaReactive` updates the plan's deadline | `heartbeat()` on the plan | [Base WETH transfer](https://sepolia.basescan.org/tx/0x7a1e755bfb7da2c13e7523019a79915299b9996ca27e183139dc3e11a73d1a3e) → [Lasna reaction](https://lasna.reactscan.net/tx/0xbf5c35bace3286bb8b0056077f8e1a95d034a8d727a9fd9997572b715b319632) → [Base heartbeat](https://sepolia.basescan.org/tx/0x3f8433bd6c41c9d606d7c672d74392b5750594a4bc14f0dbd1ef19902ff778e0) |
| Claim | cron tick | finds plans past their waiting time | `triggerByInactivity()` | [Lasna Cron100](https://lasna.reactscan.net/tx/0xd1c06f664f00cac463395740c5afd05b898a2956f1e3689291d858f16e091653) → [Lasna reaction](https://lasna.reactscan.net/tx/0xf3cdce4309ac085e26f168c9b82594865f4f6628809218b53f470cb9cea76fb0) → [Base claim](https://sepolia.basescan.org/tx/0x81bb9d74af8d997b30770c964d2264e2430e4368e47a1586c62ace01e29c0d72) |
| Payout | cron tick | finds plans past their review period | `finalize()` | [Lasna Cron100](https://lasna.reactscan.net/tx/0x0874cc3fd708611bd35f7735c9f08864911218441dca9a1eda7b3cf6bee1037c) → [Lasna reaction](https://lasna.reactscan.net/tx/0x737df50d8e5713d23176badfeab00cc8cbd9804333cfd2b03867421b004d1d2c) → [Base distribution](https://sepolia.basescan.org/tx/0xea430095dab31147404daff26425b1af968d222f08e231ab7a5378b400b0402d) |
| Cross-chain payout | `Distributed` on Base Sepolia | maps the plan to its satellite vaults | `payout()` on Unichain Sepolia | [Base distribution](https://sepolia.basescan.org/tx/0xea430095dab31147404daff26425b1af968d222f08e231ab7a5378b400b0402d) → [Lasna reaction](https://lasna.reactscan.net/tx/0xace4f13a5f0bed7c9ec7f03d91044128daf283fce959bd2286b4a3058dbe0681) → [Unichain distribution](https://unichain-sepolia.blockscout.com/tx/0x0d9e70d7bcafd3e7339c7e15fc9d606818af4376211dca6b90734ad9837300d4) |

The recorded run used a 120-second inactivity period and a 60-second review period. A positive WETH transfer from
the owner on Base Sepolia triggered the proof-of-life loop. Both vaults paid the heirs in native ETH, recorded as
`AssetPaid` with `token = address(0)`. The Base distribution transaction is also the origin of the Unichain payout.

```
Base Sepolia (home)                     Reactive Lasna                         Unichain Sepolia
───────────────────                     ──────────────                         ────────────────
PusakaRegistry ── PlanRegistered ──▶ PusakaReactive
                                        • per plan: owner, deadline,
owner's token Transfer(from=owner) ──▶    review end, satellites
  (allowlisted tokens, Base/Unichain)   • react():
                                          activity  → heartbeat()
PusakaPlan  ◀── callback ─────────────    cron tick → trigger() / finalize()
  heartbeat / trigger / finalize          Distributed → payout() ──────────────▶ SatelliteVault
  Distributed ─────────────────────▶                                              pays same shares
```

## Safety by design

- **Reactive nudges, the plan decides.** Every callback is checked against the plan's own timestamps, so a late,
  early or repeated callback can never pay early or pay twice. All timers use `block.timestamp`, never block counts.
- **Proof of life can't be faked.** Anyone can deploy a contract that emits `Transfer(from = you)`. Pusaka only
  listens to allowlisted tokens, never to every contract on a chain.
- **Only outgoing transfers count.** Anyone can send you tokens; that proves nothing.
- **Plans come from one registry.** The reactive contract only follows plans registered through `PusakaRegistry`.
- **Two triggers for a claim.** A claim opens after inactivity or after two of the three contacts confirm. The owner
  can cancel it during review by checking in.

Plain ETH transfers emit no log. Use the app's check-in button for that activity.

## Robustness

Anyone can call `triggerPublic()` on Base once an active plan reaches its inactivity deadline and `finalizePublic()` once an open claim finishes review. The plan page offers **Finalize payout** after review. Reactive uses the same Base `Distributed` event to close the watch and relay the payout to Unichain. Anyone can call `retrySatellite(plan)` on Lasna after it records the plan’s terminal state. The registry requires at least 60 seconds each for inactivity and review. All share strategies cap the bequest at one third.

## Repository

| Folder | What |
|---|---|
| `contracts/` | Foundry project: share strategies, `PusakaPlan`, `PusakaRegistry`, `SatelliteVault`, `PusakaReactive` |
| `app/` | Web app (Vite, React, TypeScript, viem) |

## Quick start

Install Git, Foundry (`forge` and `cast`), and Node.js 22.12 or newer with npm. For a live plan, use a browser
wallet with test ETH on Base Sepolia and Unichain Sepolia.

### Build and test

From the repository root, initialize the pinned contract dependencies and run the Foundry suite.

```sh
git submodule update --init
cd contracts
forge build
forge test
```

### Deploy your own contracts

Set `DEPLOYER_PRIVATE_KEY` in your shell for a deployer funded with lREACT on Lasna and test ETH on both destination
chains. From `contracts/`, run these Bash commands and enter the addresses the scripts print.

```bash
export LASNA_RPC_URL=https://lasna-rpc.rnk.dev/
export BASE_SEPOLIA_RPC_URL=https://sepolia.base.org
export UNICHAIN_SEPOLIA_RPC_URL=https://sepolia.unichain.org

forge script script/Deploy.s.sol:DeployLasna --rpc-url "$LASNA_RPC_URL" --broadcast
read -rp 'PusakaReactive address ' REACTIVE_ADDRESS
export REACTIVE_ADDRESS

forge script script/Deploy.s.sol:DeployBase --rpc-url "$BASE_SEPOLIA_RPC_URL" --broadcast
read -rp 'PusakaRegistry address ' REGISTRY_ADDRESS
export REGISTRY_ADDRESS

forge script script/Deploy.s.sol:DeployUnichain --rpc-url "$UNICHAIN_SEPOLIA_RPC_URL" --broadcast
forge script script/Deploy.s.sol:BindBaseRegistry --rpc-url "$LASNA_RPC_URL" --broadcast
```

Bind the registry before creating plans. The default proof token is WETH
(`0x4200000000000000000000000000000000000006`) on both destination chains. Use the printed contract addresses
in the app when using your own deployment. [Deployment options](contracts/README.md#deploy)

### Fund callbacks

The Lasna deployment gives `PusakaReactive` 0.3 lREACT by default. Top it up with lREACT as needed, or use
`depositTo(reactiveAddress)` on the Lasna system contract.

For each plan, use **Fund fees** on the Base and Unichain vaults or call `fundCallbacks()` with test ETH on each
chain. Fund the vault's estate balance separately. Read `reserves(vaultAddress)` and `debt(vaultAddress)` on the
destination proxies to check fee funding. [Callback proxy addresses](contracts/README.md#fund-callbacks)

### Run the app

Create `app/.env` with the public testnet deployment addresses.

```dotenv
VITE_REGISTRY_ADDRESS=0x8B0e9d11f4E6a80820a76AC87587645c291182Ba
VITE_SATELLITE_FACTORY_ADDRESS=0x91f31B8Dca5233f0d1f141688F605945fFc8869D
VITE_REACTIVE_ADDRESS=0xe5A3d103C18a63619186cbfc0a94CB8A7f0dC49D
```

`VITE_BASE_RPC_URL`, `VITE_UNICHAIN_RPC_URL`, and `VITE_LASNA_RPC_URL` override the default RPCs. Set
`VITE_DEMO=1` to simulate plan creation. `VITE_LOOP_EVIDENCE_URL` can point to published transaction records.
[App configuration](app/README.md#configuration)

From the repository root, start Vite and open the URL it prints.

```sh
cd app
npm install
npm run dev
```

### Replay the demo

Open the [judge replay](https://astrorehan.github.io/pusaka-reactive/#/demo) to see simulated balances and the
one-minute flow. Open the [read-only recorded plan](https://astrorehan.github.io/pusaka-reactive/#/plan/0xBC931643090Aa895F718DA18637C36180619CEA8)
to inspect its real receipts. For local setup, use [Run the app](#run-the-app).

To reproduce the loops live, use a fresh plan and have some Base Sepolia WETH ready for the proof transfer.

1. Open `/new` with a testnet wallet. Add heirs and contacts, link an Unichain vault, and select **Use demo preset**
   for 2 minutes of inactivity and 1 minute of review. Deposit test ETH and fund the callback reserves on both vaults.
   Check that `watchedPlan(owner)` on Lasna returns the new Base plan address.
2. Send a positive amount of Base Sepolia WETH from the plan owner's wallet. The Base plan emits `Heartbeat` and
   extends its deadline. Match the transfer hash to `HeartbeatQueued` on Lasna.
3. Leave the wallet idle. After the new deadline, a Cron100 tick opens the claim on Base (`ClaimOpened`).
   After review ends, a later tick finalizes the Base plan (`Distributed`).
4. The Base `Distributed` event triggers the Unichain payout (`SatelliteDistributed`). Check `AssetPaid` on
   both chains for the heir amounts. [Recorded transactions](#the-reactive-loops)

From the repository root, run `node scripts/check-submission-evidence.mjs` to check the recorded links and
deployment addresses offline. The check also covers the three local submission drafts when present.

## Deployed contracts

| Contract | Network | Address | Source |
|---|---|---|---|
| `PusakaRegistry` | Base Sepolia (84532) | [`0x8B0e9d11f4E6a80820a76AC87587645c291182Ba`](https://sepolia.basescan.org/address/0x8B0e9d11f4E6a80820a76AC87587645c291182Ba) | [Verified source](https://base-sepolia.blockscout.com/address/0x8B0e9d11f4E6a80820a76AC87587645c291182Ba?tab=contract) |
| `PusakaPlan` | Base Sepolia (84532) | Created by `PusakaRegistry` for each plan. Demo [`0xBC931643090Aa895F718DA18637C36180619CEA8`](https://sepolia.basescan.org/address/0xBC931643090Aa895F718DA18637C36180619CEA8) | [Verified source](https://base-sepolia.blockscout.com/address/0xBC931643090Aa895F718DA18637C36180619CEA8?tab=contract) |
| `SatelliteFactory` | Unichain Sepolia (1301) | [`0x91f31B8Dca5233f0d1f141688F605945fFc8869D`](https://unichain-sepolia.blockscout.com/address/0x91f31B8Dca5233f0d1f141688F605945fFc8869D) | [Verified source](https://unichain-sepolia.blockscout.com/address/0x91f31B8Dca5233f0d1f141688F605945fFc8869D?tab=contract) |
| `SatelliteVault` | Unichain Sepolia (1301) | Created by `SatelliteFactory` for each linked vault. Demo [`0xcc598E896Fc1534d322a57967bAFca7da803229e`](https://unichain-sepolia.blockscout.com/address/0xcc598E896Fc1534d322a57967bAFca7da803229e) | [Verified source](https://unichain-sepolia.blockscout.com/address/0xcc598E896Fc1534d322a57967bAFca7da803229e?tab=contract) |
| `PusakaReactive` | Reactive Lasna (5318007) | [`0xe5A3d103C18a63619186cbfc0a94CB8A7f0dC49D`](https://lasna.reactscan.net/address/0xe5A3d103C18a63619186cbfc0a94CB8A7f0dC49D) | [Verified source](https://lasna.reactscan.net/address/0xe5A3d103C18a63619186cbfc0a94CB8A7f0dC49D?screen=verification) · [Sourcify record](https://repo.sourcify.dev/5318007/0xe5A3d103C18a63619186cbfc0a94CB8A7f0dC49D) |

## Dependencies

- [Reactive Network](https://dev.reactive.network/) contracts library
- [OpenZeppelin Contracts](https://github.com/OpenZeppelin/openzeppelin-contracts)
- `FaraidLib` and `EstateLib` from [astrorehan/pusaka](https://github.com/astrorehan/pusaka), for the faraid template

## License

[MIT](LICENSE)
