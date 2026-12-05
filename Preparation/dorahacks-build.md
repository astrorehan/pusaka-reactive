# Pusaka

**Tagline** Your inheritance plan, set once and run by Reactive.

**Track** Set It and Forget It

## Problem

Sharing your wallet keys gives someone immediate access to your funds. Taking the keys with you can leave heirs
unable to recover anything. Dead man's switches often rely on a keeper, a server or an heir to trigger execution,
and assets can be spread across chains.

## What Pusaka does

1. Create a plan on Base Sepolia with up to 12 heirs, an equal or custom split or the Islamic faraid template, an
   optional bequest of up to one third, three trusted contacts, and inactivity and review periods.
2. That one Base transaction funds the plan, prepays its callback fees and fixes the address of the linked Unichain
   Sepolia vault. Reactive creates the vault there with the same split, so both chains commit to one
   `distributionHash`.
3. WETH and USDC can stay in the owner's wallet: an approval to a vault is collected at payout.
4. An outgoing WETH or USDC transfer from the owner's wallet on either chain, a deposit into either vault, or a
   check-in on either chain renews the inactivity deadline.
5. Reactive opens a claim when the deadline passes. Two of the three contacts can also open a claim through the
   Base plan. The owner can cancel it during review the same ways.
6. When review ends, Reactive triggers the Base payout, observes the resulting `Distributed` event and triggers the
   Unichain payout. The vaults pay the heirs directly, in ETH and tokens.

The same plan doubles as a backup for a lost wallet: name a second wallet you own as the only heir. Silence pays the
backup, including pledged WETH and USDC still sitting in the lost wallet, because the allowance was granted while the
owner still had the keys. It covers lost keys, not stolen ones.

## How Reactive is used

`PusakaReactive` on Lasna follows plans registered on Base, vault requests, owner activity on both chains, and cron
ticks. Its callbacks create the Unichain vault, renew or trigger the plan on Base, and pay out on Unichain. The Base
plan checks its own timestamps before opening or finalizing a claim. The cron subscription adapts to the next
deadline (Cron10000, Cron1000 or Cron100) and is dropped when no plan is live.

| Loop | Origin event | Reactive (Lasna) | Callback | Tx hashes |
|---|---|---|---|---|
| Vault on Unichain | `SatelliteRequested` from `PusakaRegistry` on Base Sepolia | forwards the committed split to the Unichain factory | `deployFor()` creates the vault at the address fixed on Base | [Base registration](https://sepolia.basescan.org/tx/0x2de107b45814ddf126f222575c4cb8ccd4b2e0a4ec2478e30ba9d86876594b03) → [Lasna reaction](https://lasna.reactscan.net/tx/0xf44ea89e7cb98ac7c5f18ddf6e97ea162d4fdb2d4e7555f94000f185d2cfc061) → [Unichain vault created](https://unichain-sepolia.blockscout.com/tx/0x56720d796a5cfcae534075aef1d4847b56d8f7dc2a92b98023eeeb5eaa356a48) |
| Proof of life | owner activity on Base Sepolia or Unichain Sepolia: an outgoing WETH or USDC `Transfer`, a vault deposit or a check-in (`OwnerActive`) | `PusakaReactive` relays it to the plan | `heartbeat()` on the plan | [Unichain vault deposit](https://unichain-sepolia.blockscout.com/tx/0x4c89d1316aa9b8b9f1bcca7b375f99a6f54af024d9577fdc65edc2ce4a33d3e1) → [Lasna reaction](https://lasna.reactscan.net/tx/0x6866cdb0eead2db95ce7738d4cdbe0c033afcf17c855cd2f69ad2abc478d7aaf) → [Base heartbeat](https://sepolia.basescan.org/tx/0xfc53bdc3860365953be0c12851a045abf9a941190e74608c3c67ee2eaae6ac05) |
| Claim | cron tick | finds plans past their waiting time | `triggerByInactivity()` | [Lasna Cron100](https://lasna.reactscan.net/tx/0x5b5398bb748de2a9665349baa88dfc216e4a88acd7f47c55c3121555399acc0b) → [Lasna reaction](https://lasna.reactscan.net/tx/0x6bcb4db0ee1c84ed0e5e49904ebb33f8c1705d525166c85a314cec4cc078e384) → [Base claim](https://sepolia.basescan.org/tx/0x7fe6f7f24c26a4cbc51b262ebe677250ad1b0de82494d429cd423565c12438c2) |
| Payout | cron tick | finds plans past their review period | `finalize()` | [Lasna Cron100](https://lasna.reactscan.net/tx/0x8736fc11fc133abb14b3f9d478f0ff9439680d1398e7c0dbf376bea04fa4a4b8) → [Lasna reaction](https://lasna.reactscan.net/tx/0xa1c90d3eb0f69e91517948e644986d7446d3b827afee2781773c53c1e18fb6e6) → [Base distribution](https://sepolia.basescan.org/tx/0x5b175920f8e4c8f5684abee8a34343b75aac2bd1e0bc349c5ab3c6bbbf5a1c6b) |
| Cross-chain payout | `Distributed` on Base Sepolia | maps the plan to its Unichain vault | `payout()` on Unichain Sepolia | [Base distribution](https://sepolia.basescan.org/tx/0x5b175920f8e4c8f5684abee8a34343b75aac2bd1e0bc349c5ab3c6bbbf5a1c6b) → [Lasna reaction](https://lasna.reactscan.net/tx/0x7209fce95ece041ecf54fd1de6e22a8c735ce7b94d492295d70c543a3d9b37ab) → [Unichain distribution](https://unichain-sepolia.blockscout.com/tx/0xdf4f8075fb0662d39f8d68afcb829f17d5ec848170169327e2879f5e41a7c053) |

The recorded testnet run used a 180-second inactivity period and a 120-second review period, a faraid split (wife,
son, daughter, mother) and a 10% bequest. Reactive created the Unichain vault 2 seconds after the Base
registration. A deposit into that vault was the proof of life. Both vaults paid heirs ETH and the 3 USDC pledged
from the owner's wallet on each chain, in identical shares. The Base distribution receipt also starts the Unichain
payout.

## Deployed contracts

| Contract | Network | Address | Source |
|---|---|---|---|
| `PusakaRegistry` | Base Sepolia (84532) | [`0x0BCC409C825232318e24e9cA5203E3D64BD10832`](https://sepolia.basescan.org/address/0x0BCC409C825232318e24e9cA5203E3D64BD10832) | [Sourcify exact match](https://repo.sourcify.dev/84532/0x0BCC409C825232318e24e9cA5203E3D64BD10832) |
| `PlanDeployer` | Base Sepolia (84532) | [`0xe56DF942bb24D2E257207F5fcE5D61FE1f3DB9d4`](https://sepolia.basescan.org/address/0xe56DF942bb24D2E257207F5fcE5D61FE1f3DB9d4) | [Sourcify exact match](https://repo.sourcify.dev/84532/0xe56DF942bb24D2E257207F5fcE5D61FE1f3DB9d4) |
| `PusakaPlan` | Base Sepolia (84532) | Created through `PlanDeployer` for each plan. Demo [`0xa71f524f9890Acee091A6Ee456792119088d4BAA`](https://sepolia.basescan.org/address/0xa71f524f9890Acee091A6Ee456792119088d4BAA) | [Sourcify exact match](https://repo.sourcify.dev/84532/0xa71f524f9890Acee091A6Ee456792119088d4BAA) |
| `SatelliteFactory` | Unichain Sepolia (1301) | [`0xd0727F792300c8Bd25a29fd00A181297CEcE94E5`](https://unichain-sepolia.blockscout.com/address/0xd0727F792300c8Bd25a29fd00A181297CEcE94E5) | [Sourcify exact match](https://repo.sourcify.dev/1301/0xd0727F792300c8Bd25a29fd00A181297CEcE94E5) |
| `SatelliteVault` | Unichain Sepolia (1301) | Created by Reactive through `SatelliteFactory` for each linked plan. Demo [`0xCCBF89B88eFd5975D809408Cc4C7b62BbD1d109D`](https://unichain-sepolia.blockscout.com/address/0xCCBF89B88eFd5975D809408Cc4C7b62BbD1d109D) | [Sourcify exact match](https://repo.sourcify.dev/1301/0xCCBF89B88eFd5975D809408Cc4C7b62BbD1d109D) |
| `PusakaReactive` | Reactive Lasna (5318007) | [`0xE6d902B18B6F2De6063b54af308F0B4b6AD53538`](https://lasna.reactscan.net/address/0xE6d902B18B6F2De6063b54af308F0B4b6AD53538) | [Verified source](https://lasna.reactscan.net/address/0xE6d902B18B6F2De6063b54af308F0B4b6AD53538?screen=verification) · [Sourcify exact match](https://repo.sourcify.dev/5318007/0xE6d902B18B6F2De6063b54af308F0B4b6AD53538) |

## Submission checklist

- [x] **Public repository URL:** [github.com/astrorehan/pusaka-reactive](https://github.com/astrorehan/pusaka-reactive)
- [x] **Deployed addresses:** `PusakaRegistry` [`0x0BCC409C825232318e24e9cA5203E3D64BD10832`](https://sepolia.basescan.org/address/0x0BCC409C825232318e24e9cA5203E3D64BD10832), `PlanDeployer` [`0xe56DF942bb24D2E257207F5fcE5D61FE1f3DB9d4`](https://sepolia.basescan.org/address/0xe56DF942bb24D2E257207F5fcE5D61FE1f3DB9d4), `PusakaPlan` [`0xa71f524f9890Acee091A6Ee456792119088d4BAA`](https://sepolia.basescan.org/address/0xa71f524f9890Acee091A6Ee456792119088d4BAA), `SatelliteFactory` [`0xd0727F792300c8Bd25a29fd00A181297CEcE94E5`](https://unichain-sepolia.blockscout.com/address/0xd0727F792300c8Bd25a29fd00A181297CEcE94E5), `SatelliteVault` [`0xCCBF89B88eFd5975D809408Cc4C7b62BbD1d109D`](https://unichain-sepolia.blockscout.com/address/0xCCBF89B88eFd5975D809408Cc4C7b62BbD1d109D), and `PusakaReactive` [`0xE6d902B18B6F2De6063b54af308F0B4b6AD53538`](https://lasna.reactscan.net/address/0xE6d902B18B6F2De6063b54af308F0B4b6AD53538).
- [x] **Five loop transaction hashes:**

  | Loop | Origin | Reactive | Callback |
  |---|---|---|---|
  | Vault on Unichain | `0x2de107b45814ddf126f222575c4cb8ccd4b2e0a4ec2478e30ba9d86876594b03` | `0xf44ea89e7cb98ac7c5f18ddf6e97ea162d4fdb2d4e7555f94000f185d2cfc061` | `0x56720d796a5cfcae534075aef1d4847b56d8f7dc2a92b98023eeeb5eaa356a48` |
  | Proof of life | `0x4c89d1316aa9b8b9f1bcca7b375f99a6f54af024d9577fdc65edc2ce4a33d3e1` | `0x6866cdb0eead2db95ce7738d4cdbe0c033afcf17c855cd2f69ad2abc478d7aaf` | `0xfc53bdc3860365953be0c12851a045abf9a941190e74608c3c67ee2eaae6ac05` |
  | Claim | `0x5b5398bb748de2a9665349baa88dfc216e4a88acd7f47c55c3121555399acc0b` | `0x6bcb4db0ee1c84ed0e5e49904ebb33f8c1705d525166c85a314cec4cc078e384` | `0x7fe6f7f24c26a4cbc51b262ebe677250ad1b0de82494d429cd423565c12438c2` |
  | Payout | `0x8736fc11fc133abb14b3f9d478f0ff9439680d1398e7c0dbf376bea04fa4a4b8` | `0xa1c90d3eb0f69e91517948e644986d7446d3b827afee2781773c53c1e18fb6e6` | `0x5b175920f8e4c8f5684abee8a34343b75aac2bd1e0bc349c5ab3c6bbbf5a1c6b` |
  | Cross-chain payout | `0x5b175920f8e4c8f5684abee8a34343b75aac2bd1e0bc349c5ab3c6bbbf5a1c6b` | `0x7209fce95ece041ecf54fd1de6e22a8c735ce7b94d492295d70c543a3d9b37ab` | `0xdf4f8075fb0662d39f8d68afcb829f17d5ec848170169327e2879f5e41a7c053` |
- [x] **Demo video artifact and duration:** [YouTube](https://youtu.be/yb8kCEI-mPE) · [X](https://x.com/astrorehan_/status/2129077196367299043), 2 min 38 sec.
- [x] **Official deadline:** 5 Dec 2026, 20:00 UTC (6 Dec 2026, 03:00 WIB).
- [x] **Judge replay URL:** [pusaka.space/demo](https://pusaka.space/demo).

## Demo

Open the [judge replay](https://pusaka.space/demo) for the one-minute flow with simulated
balances. Inspect the [read-only recorded plan](https://pusaka.space/plan/0xa71f524f9890Acee091A6Ee456792119088d4BAA)
for its real receipts. For local setup, use [Quick start](https://github.com/astrorehan/pusaka-reactive#quick-start).

## Built during the buildathon vs. before

Before: Pusaka on Monad (Oct 2026), faraid-only, relayer-driven. From it we import `FaraidLib` / `EstateLib` as a
dependency. Everything else, including the share strategies, plan contracts, registry, reactive contract and satellite
vaults, Reactive-created Unichain vaults, wallet token pledges and adaptive cron, was built during the buildathon. See `Preparation/` for the notes as they stood before building.
