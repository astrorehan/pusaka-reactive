# Pusaka

**Tagline** Your inheritance plan, set once and run by Reactive.

**Track** Set It and Forget It

## Problem

Sharing your wallet keys gives someone immediate access to your funds. Taking the keys with you can leave heirs
unable to recover anything. Dead man's switches often rely on a keeper, a server or an heir to trigger execution,
and assets can be spread across chains.

## What Pusaka does

1. Create a plan on Base Sepolia with heirs, an equal or custom split or the Islamic faraid template, three trusted
   contacts, and inactivity and review periods. Link an Unichain Sepolia vault to include funds on that chain.
2. An outgoing transfer of an allowlisted token from the owner's wallet on either chain renews the inactivity
   deadline. The owner can also check in from the app.
3. Reactive opens a claim when the inactivity deadline passes. Two of the three contacts can also open a claim
   through the Base plan.
4. The owner can cancel the claim by checking in or by making a qualifying transfer whose callback arrives during
   review.
5. When review ends, Reactive triggers the Base payout. It observes the resulting `Distributed` event and
   triggers the linked Unichain vault. The vaults pay the heirs directly.

## How Reactive is used

`PusakaReactive` on Lasna follows plans registered on Base, allowlisted token transfers, and cron ticks.
Its callbacks reach the plan on Base or the linked vault on Unichain. The Base plan checks its own timestamps
before opening or finalizing a claim.

The recorded testnet run used a 120-second inactivity period and a 60-second review period. A positive outgoing
WETH transfer on Base Sepolia triggered the heartbeat. Both vaults paid heirs in native ETH, with
`token = address(0)` in the `AssetPaid` events. The Base distribution receipt also starts the Unichain payout.

| Loop | Origin event | Reactive (Lasna) | Callback | Tx hashes |
|---|---|---|---|---|
| Proof of life | `Transfer(from = owner)` of an allowlisted token, Base Sepolia or Unichain Sepolia | `PusakaReactive` updates the plan's deadline | `heartbeat()` on the plan | [Base WETH transfer](https://sepolia.basescan.org/tx/0x7a1e755bfb7da2c13e7523019a79915299b9996ca27e183139dc3e11a73d1a3e) → [Lasna reaction](https://lasna.reactscan.net/tx/0xbf5c35bace3286bb8b0056077f8e1a95d034a8d727a9fd9997572b715b319632) → [Base heartbeat](https://sepolia.basescan.org/tx/0x3f8433bd6c41c9d606d7c672d74392b5750594a4bc14f0dbd1ef19902ff778e0) |
| Claim | cron tick | finds plans past their waiting time | `triggerByInactivity()` | [Lasna Cron100](https://lasna.reactscan.net/tx/0xd1c06f664f00cac463395740c5afd05b898a2956f1e3689291d858f16e091653) → [Lasna reaction](https://lasna.reactscan.net/tx/0xf3cdce4309ac085e26f168c9b82594865f4f6628809218b53f470cb9cea76fb0) → [Base claim](https://sepolia.basescan.org/tx/0x81bb9d74af8d997b30770c964d2264e2430e4368e47a1586c62ace01e29c0d72) |
| Payout | cron tick | finds plans past their review period | `finalize()` | [Lasna Cron100](https://lasna.reactscan.net/tx/0x0874cc3fd708611bd35f7735c9f08864911218441dca9a1eda7b3cf6bee1037c) → [Lasna reaction](https://lasna.reactscan.net/tx/0x737df50d8e5713d23176badfeab00cc8cbd9804333cfd2b03867421b004d1d2c) → [Base distribution](https://sepolia.basescan.org/tx/0xea430095dab31147404daff26425b1af968d222f08e231ab7a5378b400b0402d) |
| Cross-chain payout | `Distributed` on Base Sepolia | maps the plan to its satellite vaults | `payout()` on Unichain Sepolia | [Base distribution](https://sepolia.basescan.org/tx/0xea430095dab31147404daff26425b1af968d222f08e231ab7a5378b400b0402d) → [Lasna reaction](https://lasna.reactscan.net/tx/0xace4f13a5f0bed7c9ec7f03d91044128daf283fce959bd2286b4a3058dbe0681) → [Unichain distribution](https://unichain-sepolia.blockscout.com/tx/0x0d9e70d7bcafd3e7339c7e15fc9d606818af4376211dca6b90734ad9837300d4) |

## Deployed contracts

| Contract | Network | Address | Source |
|---|---|---|---|
| `PusakaRegistry` | Base Sepolia (84532) | [`0x8B0e9d11f4E6a80820a76AC87587645c291182Ba`](https://sepolia.basescan.org/address/0x8B0e9d11f4E6a80820a76AC87587645c291182Ba) | [Verified source](https://base-sepolia.blockscout.com/address/0x8B0e9d11f4E6a80820a76AC87587645c291182Ba?tab=contract) |
| `PusakaPlan` | Base Sepolia (84532) | Created by `PusakaRegistry` for each plan. Demo [`0xBC931643090Aa895F718DA18637C36180619CEA8`](https://sepolia.basescan.org/address/0xBC931643090Aa895F718DA18637C36180619CEA8) | [Verified source](https://base-sepolia.blockscout.com/address/0xBC931643090Aa895F718DA18637C36180619CEA8?tab=contract) |
| `SatelliteFactory` | Unichain Sepolia (1301) | [`0x91f31B8Dca5233f0d1f141688F605945fFc8869D`](https://unichain-sepolia.blockscout.com/address/0x91f31B8Dca5233f0d1f141688F605945fFc8869D) | [Verified source](https://unichain-sepolia.blockscout.com/address/0x91f31B8Dca5233f0d1f141688F605945fFc8869D?tab=contract) |
| `SatelliteVault` | Unichain Sepolia (1301) | Created by `SatelliteFactory` for each linked vault. Demo [`0xcc598E896Fc1534d322a57967bAFca7da803229e`](https://unichain-sepolia.blockscout.com/address/0xcc598E896Fc1534d322a57967bAFca7da803229e) | [Verified source](https://unichain-sepolia.blockscout.com/address/0xcc598E896Fc1534d322a57967bAFca7da803229e?tab=contract) |
| `PusakaReactive` | Reactive Lasna (5318007) | [`0xe5A3d103C18a63619186cbfc0a94CB8A7f0dC49D`](https://lasna.reactscan.net/address/0xe5A3d103C18a63619186cbfc0a94CB8A7f0dC49D) | [Verified source](https://lasna.reactscan.net/address/0xe5A3d103C18a63619186cbfc0a94CB8A7f0dC49D?screen=verification) · [Sourcify record](https://repo.sourcify.dev/5318007/0xe5A3d103C18a63619186cbfc0a94CB8A7f0dC49D) |

## Submission checklist

- [x] **Public repository URL:** [github.com/astrorehan/pusaka-reactive](https://github.com/astrorehan/pusaka-reactive)
- [x] **Deployed addresses:** `PusakaRegistry` [`0x8B0e9d11f4E6a80820a76AC87587645c291182Ba`](https://sepolia.basescan.org/address/0x8B0e9d11f4E6a80820a76AC87587645c291182Ba), `PusakaPlan` [`0xBC931643090Aa895F718DA18637C36180619CEA8`](https://sepolia.basescan.org/address/0xBC931643090Aa895F718DA18637C36180619CEA8), `SatelliteFactory` [`0x91f31B8Dca5233f0d1f141688F605945fFc8869D`](https://unichain-sepolia.blockscout.com/address/0x91f31B8Dca5233f0d1f141688F605945fFc8869D), `SatelliteVault` [`0xcc598E896Fc1534d322a57967bAFca7da803229e`](https://unichain-sepolia.blockscout.com/address/0xcc598E896Fc1534d322a57967bAFca7da803229e), and `PusakaReactive` [`0xe5A3d103C18a63619186cbfc0a94CB8A7f0dC49D`](https://lasna.reactscan.net/address/0xe5A3d103C18a63619186cbfc0a94CB8A7f0dC49D).
- [x] **Four loop transaction hashes:**

  | Loop | Origin | Reactive | Callback |
  |---|---|---|---|
  | Proof of life | `0x7a1e755bfb7da2c13e7523019a79915299b9996ca27e183139dc3e11a73d1a3e` | `0xbf5c35bace3286bb8b0056077f8e1a95d034a8d727a9fd9997572b715b319632` | `0x3f8433bd6c41c9d606d7c672d74392b5750594a4bc14f0dbd1ef19902ff778e0` |
  | Claim | `0xd1c06f664f00cac463395740c5afd05b898a2956f1e3689291d858f16e091653` | `0xf3cdce4309ac085e26f168c9b82594865f4f6628809218b53f470cb9cea76fb0` | `0x81bb9d74af8d997b30770c964d2264e2430e4368e47a1586c62ace01e29c0d72` |
  | Payout | `0x0874cc3fd708611bd35f7735c9f08864911218441dca9a1eda7b3cf6bee1037c` | `0x737df50d8e5713d23176badfeab00cc8cbd9804333cfd2b03867421b004d1d2c` | `0xea430095dab31147404daff26425b1af968d222f08e231ab7a5378b400b0402d` |
  | Cross-chain payout | `0xea430095dab31147404daff26425b1af968d222f08e231ab7a5378b400b0402d` | `0xace4f13a5f0bed7c9ec7f03d91044128daf283fce959bd2286b4a3058dbe0681` | `0x0d9e70d7bcafd3e7339c7e15fc9d606818af4376211dca6b90734ad9837300d4` |
- [x] **Demo video artifact and duration:** [Preparation/demo-video.mp4](demo-video.mp4), 1 min 37 sec.
- [x] **Official deadline:** 5 Dec 2026, 20:00 UTC (6 Dec 2026, 03:00 WIB).
- [x] **Judge replay URL:** [astrorehan.github.io/pusaka-reactive/#/demo](https://astrorehan.github.io/pusaka-reactive/#/demo).

## Demo

Open the [judge replay](https://astrorehan.github.io/pusaka-reactive/#/demo) for the one-minute flow with simulated
balances. Inspect the [read-only recorded plan](https://astrorehan.github.io/pusaka-reactive/#/plan/0xBC931643090Aa895F718DA18637C36180619CEA8)
for its real receipts. For local setup, use [Quick start](https://github.com/astrorehan/pusaka-reactive#quick-start).

## Built during the buildathon vs. before

Before: Pusaka on Monad (Oct 2026), faraid-only, relayer-driven. From it we import `FaraidLib` / `EstateLib` as a
dependency. Everything else, including the share strategies, plan contracts, registry, reactive contract and satellite
vaults, was built during the buildathon. See `Preparation/` for the notes as they stood before building.
