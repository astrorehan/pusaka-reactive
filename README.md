# Pusaka

**Your inheritance plan, set once and run by Reactive.** Keep using your wallet as usual. If you go quiet for good,
Reactive opens the claim, waits out a review period you can stop, and pays every heir their share, on every chain
where you hold assets. No keeper, relayer or company in between, and nobody has to press a button.

*Pusaka* is Indonesian for "heirloom".

Built for the [Reactive Omni Buildathon](https://dorahacks.io/hackathon/reactive-omni-buildathon), Set It and
Forget It track.

| | |
|---|---|
| **Web app** | _to fill_ |
| **Demo video** | _to fill_ |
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
   faraid is the first one). Three trusted contacts, a waiting time and a review period. Optionally, vaults on
   other chains.
2. **Use your wallet as usual.** Every outgoing token transfer you make, on any supported chain, restarts the
   waiting time. You never need to open Pusaka again.
3. **A claim opens** when the waiting time passes in silence, or sooner when two of your three contacts confirm.
4. **The review period.** Any sign of life from you cancels the claim.
5. **Heirs get paid.** When the review ends, the plan pays every heir their share on the home chain, then on every
   other chain where the plan holds assets.

Steps 2 to 5 are driven by Reactive. Heirs need no gas and no app.

## The reactive loops

| Loop | Origin event | Reactive (Lasna) | Callback | Tx hashes |
|---|---|---|---|---|
| Proof of life | `Transfer(from = owner)` of an allowlisted token, Base Sepolia or Unichain Sepolia | `PusakaReactive` updates the plan's deadline | `heartbeat()` on the plan | _to fill_ |
| Claim | cron tick | finds plans past their waiting time | `triggerByInactivity()` | _to fill_ |
| Payout | cron tick | finds plans past their review period | `finalize()` | _to fill_ |
| Cross-chain payout | `Distributed` on Base Sepolia | maps the plan to its satellite vaults | `payout()` on Unichain Sepolia | _to fill_ |

```
Base Sepolia (home)                     Reactive Lasna                         Unichain Sepolia
───────────────────                     ──────────────                         ────────────────
PusakaRegistry ── PlanRegistered ──▶ PusakaReactive
                                        • per plan: owner, deadline,
owner's token Transfer(from=owner) ──▶    review end, satellites
  (allowlisted tokens, any chain)       • react():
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
- **Two ways in, one way out.** A claim opens by silence or by two of three contacts; any sign of life during the
  review period closes it.

Known limit: sending plain ETH emits no log, so Reactive cannot see it. Any token transfer, swap, or the check-in
button counts.

## Repository

| Folder | What |
|---|---|
| `contracts/` | Foundry project: share strategies, `PusakaPlan`, `PusakaRegistry`, `SatelliteVault`, `PusakaReactive` |
| `app/` | Web app (Vite, React, TypeScript, viem) |

_Layout to be confirmed as the build lands._

## Quick start

_to fill: build, test, deploy to Lasna + Base Sepolia + Unichain Sepolia, fund the callback deposits, run the app._

## Deployed contracts

| Contract | Network | Address |
|---|---|---|
| `PusakaRegistry` | Base Sepolia (84532) | _to fill_ |
| `PusakaPlan` | Base Sepolia (84532) | _to fill_ |
| `SatelliteVault` | Unichain Sepolia (1301) | _to fill_ |
| `PusakaReactive` | Reactive Lasna (5318007) | _to fill_ |

## Dependencies

- [Reactive Network](https://dev.reactive.network/) contracts library
- [OpenZeppelin Contracts](https://github.com/OpenZeppelin/openzeppelin-contracts)
- `FaraidLib` and `EstateLib` from [astrorehan/pusaka](https://github.com/astrorehan/pusaka), for the faraid template

## License

MIT
