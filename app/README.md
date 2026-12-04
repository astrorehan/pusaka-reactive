# Pusaka web app

Run these commands from the `app/` directory.

```sh
npm ci
npm run dev
npm run build
npm run lint
```

Open `/demo` for a one-minute replay with links to the recorded transactions on Base Sepolia, Reactive Lasna and Unichain Sepolia. The replay uses a simulated balance. Its explorer links follow a separate testnet plan through proof of life, claim, Base payout and Unichain payout.

Open `/plan/demo` to try the plan controls without a wallet. Simulate a token transfer or advance to the next scheduled event. Pick an heir to see the estimated or received amount by chain. Use `/new?demo=1` to create another demo plan in this browser. The app defaults to demo creation when the registry is unavailable.

| Route | Layout | Page |
| --- | --- | --- |
| `/` | Marketing | Product landing page and plan link opener |
| `/docs` | Workspace | How Pusaka works, then guides to plans, proof of life, claims, payouts, tokens and fees, safety and the deployed contracts |
| `/my-plan` | Workspace | Latest plan for the connected wallet, with a creation action when there’s no plan |
| `/new` | Workspace | Heirs, Safety & timing, and Review & fund. Add `?demo=1` for simulated creation or `?split=custom` or `?split=faraid` to choose a template. |
| `/demo` | Workspace | Guided replay and recorded testnet transactions |
| `/plan` | Workspace | Open a contract address, shared link or downloaded plan file |
| `/plan/:id` | Workspace | Plan state, vaults, shares, and the actions available to the connected wallet |
| `/plan/:id/ready` | Workspace | Registration confirmation with copy, download, share and receipt links |
| `/activity` | Workspace | Reactive loop timeline for the connected wallet’s latest plan |
| `/plan/:id/activity` | Workspace | Reactive loop timeline for a specific plan |
| `/heir/:id/:recipient` | Workspace | An heir or bequest recipient’s share and payment status on each chain |

## Configuration

| Variable | Purpose |
| --- | --- |
| `VITE_REGISTRY_ADDRESS` | Base Sepolia `PusakaRegistry`. Required for live plans. |
| `VITE_SATELLITE_FACTORY_ADDRESS` | Unichain Sepolia `SatelliteFactory`. Used to show when Reactive created a plan's Unichain vault. |
| `VITE_REGISTRY_BLOCK` | Block the registry was deployed in. Base Sepolia history (timeline, contact confirmations, plans for me) is read from Blockscout starting there. |
| `VITE_REACTIVE_ADDRESS` | Lasna `PusakaReactive`. Defaults to the registry’s `reactiveSender()` for live timelines. |
| `VITE_BASE_RPC_URL` | Optional Base Sepolia RPC override. |
| `VITE_UNICHAIN_RPC_URL` | Optional Unichain Sepolia RPC override. |
| `VITE_LASNA_RPC_URL` | Optional Lasna RPC override. The default is `https://lasna-rpc.rnk.dev/`. |
| `VITE_DEMO` | Set to `1` to force demo mode. |
| `VITE_LOOP_EVIDENCE_URL` | Optional URL for published transaction triples. Useful for historical loops or retries with ambiguous callback matches. |

Use a browser-injected wallet such as MetaMask or Rabby with test ETH on the chains you fund. The wizard deploys an optional satellite first, then registers and funds the Base plan. The same salt links both deployments. An optional bequest reserves up to one third of each funded vault before the heirs split the rest. Deposit test ETH and fund the separate callback reserve on each vault from the plan page. Names entered during live creation appear in the wizard and its confirmation. Fund the Lasna contract as part of contract deployment.

For Vercel, set the project root to `app`. The SPA rewrite in `vercel.json` also serves direct plan and heir links.
Production runs on Vercel at [www.pusaka.space](https://www.pusaka.space/), with the docs on [docs.pusaka.space](https://docs.pusaka.space/) from the same build. The GitHub Pages mirror uses `#/` URLs so shared links load directly on the static host.

## Contract integration

The React screens use `src/lib/pusaka/` for contract reads, writes and timeline queries. The ABI subset in `src/lib/pusaka/abi.ts` follows the exported artifacts.

- `PusakaRegistry.createPlan(Config, salt, satellite)` accepts the initial Base ETH deposit. The adapter verifies the resulting address using `PlanRegistered` and the registry’s `plans(planId)` mapping.
- `PusakaPlan.summary()`, `distribution()` and `witnesses(index)` provide the plan view. `WitnessConfirmed` identifies contacts who have confirmed. `checkIn()` also cancels a claim during review. A contact calls `confirmWitness()`. Once review ends, any connected wallet can select **Finalize payout** to call `finalizePublic()` on Base.
- `SatelliteFactory.createVault(salt, shares, tokens)` returns the matching Unichain vault through `VaultCreated`. The wizard simulates the Base registration before requesting a new vault transaction. The adapter verifies the vault’s plan ID, owner and distribution commitment before linking it. Reactive invokes `SatelliteVault.payout(...)`.
- Both vaults accept native ETH and expose `fundCallbacks()` for the separate fee reserve. Active Unichain withdrawals require a Base authorization and a separate callback on Unichain. Closing the plan releases the home vault immediately and the linked vault after its release callback.
- `AssetPaid` supplies per-heir ETH amounts after payout. The heir page links to the payout receipt and shows deferred funds. A recipient can withdraw deferred ETH to another address by signing with the receiving wallet.
- Equal, custom and core-family faraid plans use the matching contract strategies. When siblings receive a share, the app saves the calculator’s result as a fixed split.
- The timeline scans the most recent 3,600 blocks on each network for destination events and Lasna’s `HeartbeatQueued` and `CallbackQueued` events. Lasna receipt references supply the source chain and transaction for Omni reactions. The timeline compares block timestamps and leaves unmatched hops open. The recorded testnet plan includes embedded evidence for all four loops.

The optional timeline evidence file is a JSON array. Each entry has a `plan` address, a `kind` of `heartbeat`, `claim`, `payout` or `satellite`, and three objects called `origin`, `reactive` and `callback`. Each object has a `chain` of `base`, `unichain` or `lasna` and a transaction `hash`. Keep the file on the app origin or serve it with CORS. The adapter checks the receipts and reads their actual block timestamps.
