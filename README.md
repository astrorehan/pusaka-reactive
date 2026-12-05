# Pusaka

**Your inheritance plan, set once and run by Reactive.** One transaction on Base Sepolia registers the plan, funds
it and has Reactive create a matching vault on Unichain Sepolia. Everyday wallet activity keeps it waiting. When
you go quiet for your whole waiting period, Reactive opens a claim and, after a review period you can stop, pays
every heir on both chains, including WETH and USDC you never had to move out of your wallet.

*Pusaka* is Indonesian for "heirloom".

Built for the [Reactive Omni Buildathon](https://dorahacks.io/hackathon/reactive-omni-buildathon), Set It and
Forget It track.

| | |
|---|---|
| **Demo video** | [Watch on YouTube](https://youtu.be/yb8kCEI-mPE) · [Watch on X](https://x.com/astrorehan_/status/2129077196367299043) · [MP4 in the repo](Preparation/demo-video.mp4) · 2 min 38 sec |
| **Demo replay** | [Open the judge replay](https://pusaka.space/demo) · [Read-only recorded plan](https://pusaka.space/plan/0xa71f524f9890Acee091A6Ee456792119088d4BAA) |
| **Public repository** | [github.com/astrorehan/pusaka-reactive](https://github.com/astrorehan/pusaka-reactive) |
| **Official deadline** | 5 Dec 2026, 20:00 UTC (6 Dec 2026, 03:00 WIB) |
| **Web app** | [Open the testnet app](https://pusaka.space/) or [run locally](#run-the-app) |
| **Docs** | [docs.pusaka.space](https://docs.pusaka.space/) |
| **Deployed contracts** | [below](#deployed-contracts) |
| **On-chain loops** | [below](#the-reactive-loops) |

## Why

If nobody has your keys when you die, your crypto is gone for good. If somebody has them, they can take everything
today. Dead man's switches exist, but they all need someone to keep poking them: a keeper bot, a server, or an heir
who knows the contract exists and has gas to call it. And most people's assets are spread over more than one chain.

Inheritance is the purest set-it-and-forget-it problem. The one event that matters is the owner **not** doing
anything, and the owner is by definition not around when it happens. So the plan has to run itself.

## How it works

1. **Write the plan once.** Up to 12 heirs and how to split: **equal**, **your own shares**, or **Islamic faraid**
   (husband, wife, son, daughter, father, mother), plus an optional bequest of up to one third to anyone. Choose
   three trusted contacts, a waiting time and a review period.
2. **Sign once, on Base.** The registration funds the Base vault, prepays its callback fees, and fixes the address
   of the Unichain vault. Reactive creates that vault on Unichain with the same split, so both chains commit to
   the same `distributionHash`. You can fund the Unichain address right away.
3. **Keep your tokens.** WETH and USDC can stay in your wallet. Approve them to a vault and the payout collects
   `min(allowance, balance)` from your wallet. Revoking the approval never blocks the payout.
4. **Live normally.** An outgoing WETH or USDC transfer from your wallet on either chain, a deposit into either
   vault, or a check-in on either chain restarts the waiting time.
5. **A claim opens** when the waiting time passes in silence, or sooner when two of your three contacts confirm.
   During the review period, any of the activity above cancels it if it reaches Base before review ends.
6. **Heirs get paid.** When review ends, the Base vault pays every heir, then Reactive has the Unichain vault pay
   the same shares. Heirs need no gas and no app.

Steps 2 to 6 are driven by Reactive callbacks.

**Also a backup for a lost wallet.** Make a second wallet you own the only heir. If you lose the first one, it goes
silent and the plan pays the backup, including pledged WETH and USDC that never left the lost wallet: the allowance
was granted while you still had the keys, so nobody has to sign for the old wallet again. It covers lost keys, not
stolen ones: whoever holds a key can withdraw, cancel the plan and reset the clock.

## The reactive loops

| Loop | Origin event | Reactive (Lasna) | Callback | Tx hashes |
|---|---|---|---|---|
| Vault on Unichain | `SatelliteRequested` from `PusakaRegistry` on Base Sepolia | forwards the committed split to the Unichain factory | `deployFor()` creates the vault at the address fixed on Base | [Base registration](https://sepolia.basescan.org/tx/0x2de107b45814ddf126f222575c4cb8ccd4b2e0a4ec2478e30ba9d86876594b03) → [Lasna reaction](https://lasna.reactscan.net/tx/0xf44ea89e7cb98ac7c5f18ddf6e97ea162d4fdb2d4e7555f94000f185d2cfc061) → [Unichain vault created](https://unichain-sepolia.blockscout.com/tx/0x56720d796a5cfcae534075aef1d4847b56d8f7dc2a92b98023eeeb5eaa356a48) |
| Proof of life | owner activity on Base Sepolia or Unichain Sepolia: an outgoing WETH or USDC `Transfer`, a vault deposit or a check-in (`OwnerActive`) | `PusakaReactive` relays it to the plan | `heartbeat()` on the plan | [Unichain vault deposit](https://unichain-sepolia.blockscout.com/tx/0x4c89d1316aa9b8b9f1bcca7b375f99a6f54af024d9577fdc65edc2ce4a33d3e1) → [Lasna reaction](https://lasna.reactscan.net/tx/0x6866cdb0eead2db95ce7738d4cdbe0c033afcf17c855cd2f69ad2abc478d7aaf) → [Base heartbeat](https://sepolia.basescan.org/tx/0xfc53bdc3860365953be0c12851a045abf9a941190e74608c3c67ee2eaae6ac05) |
| Claim | cron tick | finds plans past their waiting time | `triggerByInactivity()` | [Lasna Cron100](https://lasna.reactscan.net/tx/0x5b5398bb748de2a9665349baa88dfc216e4a88acd7f47c55c3121555399acc0b) → [Lasna reaction](https://lasna.reactscan.net/tx/0x6bcb4db0ee1c84ed0e5e49904ebb33f8c1705d525166c85a314cec4cc078e384) → [Base claim](https://sepolia.basescan.org/tx/0x7fe6f7f24c26a4cbc51b262ebe677250ad1b0de82494d429cd423565c12438c2) |
| Payout | cron tick | finds plans past their review period | `finalize()` | [Lasna Cron100](https://lasna.reactscan.net/tx/0x8736fc11fc133abb14b3f9d478f0ff9439680d1398e7c0dbf376bea04fa4a4b8) → [Lasna reaction](https://lasna.reactscan.net/tx/0xa1c90d3eb0f69e91517948e644986d7446d3b827afee2781773c53c1e18fb6e6) → [Base distribution](https://sepolia.basescan.org/tx/0x5b175920f8e4c8f5684abee8a34343b75aac2bd1e0bc349c5ab3c6bbbf5a1c6b) |
| Cross-chain payout | `Distributed` on Base Sepolia | maps the plan to its Unichain vault | `payout()` on Unichain Sepolia | [Base distribution](https://sepolia.basescan.org/tx/0x5b175920f8e4c8f5684abee8a34343b75aac2bd1e0bc349c5ab3c6bbbf5a1c6b) → [Lasna reaction](https://lasna.reactscan.net/tx/0x7209fce95ece041ecf54fd1de6e22a8c735ce7b94d492295d70c543a3d9b37ab) → [Unichain distribution](https://unichain-sepolia.blockscout.com/tx/0xdf4f8075fb0662d39f8d68afcb829f17d5ec848170169327e2879f5e41a7c053) |

The recorded run used a 180-second waiting period and a 120-second review period, a faraid split between a wife,
a son, a daughter and a mother, and a 10% bequest. The Unichain vault existed 2 seconds after the Base registration.
A 0.0003 ETH deposit into that vault was the proof of life. Each vault held 0.0003 ETH, and 3 USDC was pledged
from the owner's wallet on each chain. Both payouts sent ETH and USDC in the same shares: bequest 10%, then
9/72, 34/72, 17/72 and 12/72 of the rest. The Base distribution transaction is also the origin of the Unichain
payout. After the last plan closed, Reactive dropped its cron subscription.

```
Base Sepolia (home)                     Reactive Lasna                         Unichain Sepolia
───────────────────                     ──────────────                         ────────────────
PusakaRegistry ── PlanRegistered ────▶ PusakaReactive
               ── SatelliteRequested ▶  • deployFor() ───────────────────────▶ SatelliteFactory
                                        • per plan: owner, deadline,             creates SatelliteVault
owner activity (WETH/USDC transfers,      review end, Unichain vault             at the address Base fixed
  deposits, check-ins, both chains) ──▶ • react():                                    │
                                          activity  → heartbeat()   ◀── OwnerActive ──┘
PusakaPlan  ◀── callback ─────────────    cron tick → trigger() / finalize()
  heartbeat / trigger / finalize          Distributed → payout() ──────────────▶ SatelliteVault
  Distributed ─────────────────────▶                                              pays same shares
```

## Safety by design

- **Reactive nudges, the plan decides.** Every callback is checked against the plan's own timestamps, so a late,
  early or repeated callback can never pay early or pay twice. All timers use `block.timestamp`, never block counts.
- **One split, two chains.** The Unichain vault's CREATE2 salt includes the plan ID, the split's hash and its
  tokens. Only a vault with the split committed on Base can occupy the address Base expects, and every cross-chain
  callback checks the plan ID and `distributionHash` again.
- **Proof of life can't be faked.** Anyone can deploy a contract that emits `Transfer(from = you)`. Pusaka only
  listens to allowlisted tokens and to the plan's own vaults, never to every contract on a chain.
- **Only your own activity counts.** Incoming transfers prove nothing, and the payout pulling pledged tokens from
  your wallet is not treated as activity.
- **Plans come from one registry.** The reactive contract only follows plans registered through `PusakaRegistry`.
- **Two triggers for a claim.** A claim opens after inactivity or after two of the three contacts confirm. The owner
  can cancel it during review.

Plain ETH transfers to other addresses emit no log. Use a check-in, a deposit or a WETH or USDC transfer instead.

## Robustness

- **Cheap while idle.** Reactive subscribes to one cron at a time: Cron10000 (about 3 hours) while the next
  deadline is more than 8 hours away, Cron1000 (about 18 minutes) within 8 hours, and Cron100 within 20 minutes.
  Heartbeat callbacks are spaced by a twentieth of the waiting time.
- **Public fallbacks.** Anyone can call `triggerPublic()` once an active plan passes its deadline and
  `finalizePublic()` once review ends. Both emit the same events Reactive follows. Anyone can call
  `retrySatellite(plan)` and `repairSubscriptions(plan)` on Lasna.
- **Manual vault fallback.** If the vault callback never arrives, the owner can call `createVault` on Unichain with
  the plan's salt, split and tokens. It lands at the same address; a late callback then does nothing.
- **Failed transfers don't block heirs.** If pushing a payment fails, the vault records it and the heir can
  withdraw it later. A revoked or failing token pledge is skipped.
- **Limits.** At least 60 seconds each for waiting and review, up to 12 heirs, a bequest of at most one third, and
  at least 0.01% of the estate per heir. The largest vault is created in about 2.5M gas and paid out within the 2M
  callback gas limit.

## Repository

| Folder | What |
|---|---|
| `contracts/` | Foundry project: share strategies, `PusakaPlan`, `PusakaRegistry`, `PlanDeployer`, `SatelliteFactory`, `SatelliteVault`, `PusakaReactive` |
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
chains. From `contracts/`, run these Bash commands and enter the addresses the scripts print. Unichain comes before
Base because the registry stores the factory address and the vault init code hash; both scripts print the hash.

```bash
export LASNA_RPC_URL=https://lasna-rpc.rnk.dev/
export BASE_SEPOLIA_RPC_URL=https://sepolia.base.org
export UNICHAIN_SEPOLIA_RPC_URL=https://sepolia.unichain.org

forge script script/Deploy.s.sol:DeployLasna --rpc-url "$LASNA_RPC_URL" --broadcast
read -rp 'PusakaReactive address ' REACTIVE_ADDRESS
export REACTIVE_ADDRESS

forge script script/Deploy.s.sol:DeployUnichain --rpc-url "$UNICHAIN_SEPOLIA_RPC_URL" --broadcast
read -rp 'SatelliteFactory address ' SATELLITE_FACTORY_ADDRESS
export SATELLITE_FACTORY_ADDRESS

forge script script/Deploy.s.sol:DeployBase --rpc-url "$BASE_SEPOLIA_RPC_URL" --broadcast
read -rp 'PusakaRegistry address ' REGISTRY_ADDRESS
export REGISTRY_ADDRESS

forge script script/Deploy.s.sol:BindBaseRegistry --rpc-url "$LASNA_RPC_URL" --broadcast
```

Bind the registry and factory before creating plans. The default tokens are WETH
(`0x4200000000000000000000000000000000000006`) and Circle's test USDC on each destination chain. Use the printed
contract addresses in the app when using your own deployment. [Deployment options](contracts/README.md#deploy)

### Fund callbacks

The Lasna deployment gives `PusakaReactive` 0.3 lREACT by default (`LASNA_ENDOWMENT`). Top it up with lREACT as
needed, or use `depositTo(reactiveAddress)` on the Lasna system contract.

Each plan registration adds a small reserve for the Base vault's callback fees. The Unichain factory pays the fee
for each vault Reactive creates from its own reserve (`FACTORY_FEE_RESERVE`, about 0.000004 ETH per vault on the
recorded run). Use **Fund fees** on the plan page, or `fundCallbacks()`, to add to either vault's reserve; the
Unichain reserve can be prepaid before the vault exists. Read `reserves(address)` and `debt(address)` on the
destination proxies to check fee funding. [Callback proxy addresses](contracts/README.md#fund-callbacks)

### Run the app

Create `app/.env` with the public testnet deployment addresses.

```dotenv
VITE_REGISTRY_ADDRESS=0x0BCC409C825232318e24e9cA5203E3D64BD10832
VITE_SATELLITE_FACTORY_ADDRESS=0xd0727F792300c8Bd25a29fd00A181297CEcE94E5
VITE_REACTIVE_ADDRESS=0xE6d902B18B6F2De6063b54af308F0B4b6AD53538
VITE_REGISTRY_BLOCK=66882845
```

`VITE_BASE_RPC_URL`, `VITE_UNICHAIN_RPC_URL`, and `VITE_LASNA_RPC_URL` override the default RPCs. Set
`VITE_DEMO=1` to simulate plan creation. `VITE_REGISTRY_BLOCK` is the registry's deployment block, where history
searches start. `VITE_LOOP_EVIDENCE_URL` can point to published transaction records.
[App configuration](app/README.md#configuration)

From the repository root, start Vite and open the URL it prints.

```sh
cd app
npm install
npm run dev
```

### Replay the demo

Open the [judge replay](https://pusaka.space/demo) to see simulated balances and the
one-minute flow. Open the [read-only recorded plan](https://pusaka.space/plan/0xa71f524f9890Acee091A6Ee456792119088d4BAA)
to inspect its real receipts. For local setup, use [Run the app](#run-the-app).

To reproduce the loops live with a testnet wallet:

1. Open `/new`. Add heirs and contacts (or **Fill test example**), keep **Link a Unichain Sepolia vault** on, and
   select **Quick test timing** for 2 minutes of inactivity and 1 minute of review (**Fill test example** sets it
   too). Create and fund the plan in one Base transaction.
2. Open the plan. Within seconds the Unichain vault turns from **Pending** to open: Reactive created it. Optionally
   pledge WETH or USDC from your wallet on either chain.
3. Deposit into the Unichain vault, check in on Unichain, or send WETH or USDC from the owner's wallet. The Base
   plan emits `Heartbeat` and extends its deadline. The plan's activity timeline shows each hop.
4. Leave the wallet idle. After the deadline, a Cron100 tick opens the claim on Base (`ClaimOpened`). After review
   ends, a later tick finalizes it (`Distributed`), and the Unichain vault pays the same shares
   (`SatelliteDistributed`). Check `AssetPaid` and `OwnerAssetsCollected` on both chains.
   [Recorded transactions](#the-reactive-loops)

From the repository root, run `node scripts/check-submission-evidence.mjs` to check the recorded links and
deployment addresses offline. The check also covers the three local submission drafts when present.

## Deployed contracts

| Contract | Network | Address | Source |
|---|---|---|---|
| `PusakaRegistry` | Base Sepolia (84532) | [`0x0BCC409C825232318e24e9cA5203E3D64BD10832`](https://sepolia.basescan.org/address/0x0BCC409C825232318e24e9cA5203E3D64BD10832) | [Sourcify exact match](https://repo.sourcify.dev/84532/0x0BCC409C825232318e24e9cA5203E3D64BD10832) |
| `PlanDeployer` | Base Sepolia (84532) | [`0xe56DF942bb24D2E257207F5fcE5D61FE1f3DB9d4`](https://sepolia.basescan.org/address/0xe56DF942bb24D2E257207F5fcE5D61FE1f3DB9d4) | [Sourcify exact match](https://repo.sourcify.dev/84532/0xe56DF942bb24D2E257207F5fcE5D61FE1f3DB9d4) |
| `PusakaPlan` | Base Sepolia (84532) | Created through `PlanDeployer` for each plan. Demo [`0xa71f524f9890Acee091A6Ee456792119088d4BAA`](https://sepolia.basescan.org/address/0xa71f524f9890Acee091A6Ee456792119088d4BAA) | [Sourcify exact match](https://repo.sourcify.dev/84532/0xa71f524f9890Acee091A6Ee456792119088d4BAA) |
| `SatelliteFactory` | Unichain Sepolia (1301) | [`0xd0727F792300c8Bd25a29fd00A181297CEcE94E5`](https://unichain-sepolia.blockscout.com/address/0xd0727F792300c8Bd25a29fd00A181297CEcE94E5) | [Sourcify exact match](https://repo.sourcify.dev/1301/0xd0727F792300c8Bd25a29fd00A181297CEcE94E5) |
| `SatelliteVault` | Unichain Sepolia (1301) | Created by Reactive through `SatelliteFactory` for each linked plan. Demo [`0xCCBF89B88eFd5975D809408Cc4C7b62BbD1d109D`](https://unichain-sepolia.blockscout.com/address/0xCCBF89B88eFd5975D809408Cc4C7b62BbD1d109D) | [Sourcify exact match](https://repo.sourcify.dev/1301/0xCCBF89B88eFd5975D809408Cc4C7b62BbD1d109D) |
| `PusakaReactive` | Reactive Lasna (5318007) | [`0xE6d902B18B6F2De6063b54af308F0B4b6AD53538`](https://lasna.reactscan.net/address/0xE6d902B18B6F2De6063b54af308F0B4b6AD53538) | [Verified source](https://lasna.reactscan.net/address/0xE6d902B18B6F2De6063b54af308F0B4b6AD53538?screen=verification) · [Sourcify exact match](https://repo.sourcify.dev/5318007/0xE6d902B18B6F2De6063b54af308F0B4b6AD53538) |

## Dependencies

- [Reactive Network](https://dev.reactive.network/) contracts library
- [OpenZeppelin Contracts](https://github.com/OpenZeppelin/openzeppelin-contracts)
- `FaraidLib` and `EstateLib` from [astrorehan/pusaka](https://github.com/astrorehan/pusaka), for the faraid template

## License

[MIT](LICENSE)
