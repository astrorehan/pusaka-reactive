# Pusaka web app

Run these commands from the `app/` directory.

```sh
npm ci
npm run dev
npm run build
npm run lint
```

The app starts in demo mode when a Base Sepolia registry address is unavailable. Open `/plan/demo`, simulate an outgoing token transfer, then use **Advance to next event** to see the claim, the Base payout and the Unichain payout. Pick an heir on the plan page to see the payout by chain. The wizard at `/new?demo=1` can create another simulated plan in your browser.

## Configuration

| Variable | Purpose |
| --- | --- |
| `VITE_REGISTRY_ADDRESS` | Base Sepolia `PusakaRegistry`. Required for live plans. |
| `VITE_SATELLITE_FACTORY_ADDRESS` | Unichain Sepolia `SatelliteFactory`. Enables linked vault creation. |
| `VITE_REACTIVE_ADDRESS` | Lasna `PusakaReactive`. Defaults to the registry’s `reactiveSender()` for live timelines. |
| `VITE_BASE_RPC_URL` | Optional Base Sepolia RPC override. |
| `VITE_UNICHAIN_RPC_URL` | Optional Unichain Sepolia RPC override. |
| `VITE_LASNA_RPC_URL` | Optional Lasna RPC override. The default is `https://lasna-rpc.rnk.dev/`. |
| `VITE_DEMO` | Set to `1` to force demo mode. |
| `VITE_LOOP_EVIDENCE_URL` | Optional URL for published transaction triples. Useful for historical loops or retries with ambiguous callback matches. |

Use a browser-injected wallet such as MetaMask or Rabby with test ETH on the chains you fund. The wizard deploys an optional satellite first, then registers and funds the Base plan. The same salt links both deployments. Add satellite funds and separate callback reserves from the plan page. Names entered during live creation appear only in the wizard. Fund the Lasna contract as part of contract deployment.

For Vercel, set the project root to `app`. The SPA rewrite in `vercel.json` also serves direct plan and heir links.

## Contract integration

The ABI subset in `src/lib/pusaka/abi.ts` follows the contract sources. Reconcile it with the deployed ABI artifacts before pointing the UI at a deployment. The React screens use `src/lib/pusaka/` for reads, writes and timeline queries.

- `PusakaRegistry.createPlan(Config, salt, satellite)` accepts the initial Base ETH deposit. The adapter verifies the resulting address using `PlanRegistered` and the registry’s `plans(planId)` mapping.
- `PusakaPlan.summary()`, `distribution()` and `witnesses(index)` provide the plan view. `WitnessConfirmed` identifies contacts who have confirmed. `checkIn()` also cancels a claim during review. A contact calls `confirmWitness()`.
- `SatelliteFactory.createVault(salt, shares, tokens)` returns the matching Unichain vault through `VaultCreated`. The adapter verifies its plan ID, owner and distribution commitment before linking it. Reactive invokes `SatelliteVault.payout(...)`.
- Both vaults accept native ETH and expose `fundCallbacks()` for the separate fee reserve. `AssetPaid` supplies per-heir ETH amounts after payout. The UI shows when a transfer was deferred. Test ETH is the funding asset in the app.
- Equal, custom and core-family faraid plans use the matching contract strategies. When siblings receive a share, the app saves the calculator’s result as a fixed split.
- The timeline scans the most recent 3,600 blocks on each network for destination events and Lasna’s `HeartbeatQueued` and `CallbackQueued` events. It can decode a recorded origin from `react(LogRecord)`. It reports elapsed seconds from block timestamps and leaves unmatched hops open.

The optional timeline evidence file is a JSON array. Each entry has a `plan` address, a `kind` of `heartbeat`, `claim`, `payout` or `satellite`, and three objects called `origin`, `reactive` and `callback`. Each object has a `chain` of `base`, `unichain` or `lasna` and a transaction `hash`. Keep the file on the app origin or serve it with CORS. The adapter checks the receipts and reads their actual block timestamps.
