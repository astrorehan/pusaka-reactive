// The Loop Explorer's data: for each of the five Reactive loops, what can start it, what it can end in, and the
// route between them: which chain each hop runs on, what the contracts check, and the recorded transactions.
// Inline text uses the same mini Markdown as the reader (`code`, **bold**).
import type { Network, LoopKind } from '../../lib/pusaka/types';
import { PAYOUT_GAP, loopSeconds } from './evidence';

/** Who sits at either end of the rail: a chain, or people acting directly. */
export type Party = Network | 'owner' | 'contacts' | 'anyone';

export interface FlowChoice { id: string; label: string; sub: string; warn?: true }

export interface FlowHop { chain: Network; label: string }

export interface FlowTag { text: string; tone?: 'accent' | 'warn' }

export interface FlowRoute {
  from: { party: Party; text: string };
  to: { party: Party; text: string };
  /** Two hops for a direct call, three when Reactive carries it across chains. */
  hops: FlowHop[];
  tone: 'ok' | 'warn';
  tags: FlowTag[];
  steps: { actor: string; text: string }[];
  note: string;
  /** The reader section that explains this route. */
  spec: string;
}

export interface Flow {
  id: LoopKind;
  title: string;
  left: { label: string; choices: FlowChoice[] };
  right: { label: string; choices: FlowChoice[] };
  resolve: (left: string, right: string) => FlowRoute;
}

const seconds = (value: number) => `${value} s`;

const vault: Flow = {
  id: 'vault',
  title: 'Vault on Unichain',
  left: {
    label: '/ Trigger',
    choices: [
      { id: 'registered', label: 'Plan registered on Base', sub: 'createPlan(), one signature' },
      { id: 'stalled', label: 'Callback never arrives', sub: 'Lasna or Unichain stalls', warn: true },
    ],
  },
  right: {
    label: '/ Outcome',
    choices: [
      { id: 'live', label: 'Vault live, same split', sub: 'deployFor() on Unichain' },
      { id: 'early', label: 'Funds sent early are kept', sub: 'Address fixed on Base' },
    ],
  },
  resolve(left, right) {
    if (left === 'stalled') {
      return {
        from: { party: 'owner', text: 'Owner, after a stalled callback' },
        to: { party: 'unichain', text: right === 'early' ? 'Same address · early funds inside' : 'Vault live · same split' },
        hops: [{ chain: 'unichain', label: 'createVault()' }, { chain: 'unichain', label: 'Same address' }],
        tone: 'warn',
        tags: [{ text: 'Owner fallback', tone: 'warn' }, { text: 'createVault(salt, shares, tokens, fee)' }, { text: 'Late callback does nothing' }],
        steps: [
          { actor: 'Owner', text: 'calls `createVault()` on the Unichain `SatelliteFactory` with the plan’s salt, split and tokens.' },
          { actor: 'SatelliteFactory', text: 'derives the plan id from the caller and the salt, so only the owner lands on the address Base fixed.' },
          { actor: 'Reactive', text: 'if its callback arrives later, `deployFor()` finds the vault already there and does nothing.' },
        ],
        note: 'Anything sent to the address before the vault existed is inside it either way.',
        spec: 'fallbacks',
      };
    }
    const early = right === 'early';
    return {
      from: { party: 'base', text: early ? 'Address fixed at registration' : 'Plan registered on Base' },
      to: { party: 'unichain', text: early ? 'Funds sent early are kept' : 'Vault live · same split' },
      hops: [{ chain: 'base', label: 'createPlan()' }, { chain: 'lasna', label: 'SatelliteRequested' }, { chain: 'unichain', label: 'deployFor()' }],
      tone: 'ok',
      tags: early
        ? [{ text: 'CREATE2 address', tone: 'accent' }, { text: 'Known before the vault exists' }, { text: 'Nothing to move later' }]
        : [{ text: 'One signature, on Base', tone: 'accent' }, { text: 'Same split, same distributionHash' }, { text: `Recorded run: ${seconds(loopSeconds('vault'))}` }],
      steps: early
        ? [
            { actor: 'Registry', text: 'fixes the Unichain vault’s address on Base when the plan is created, before the vault exists.' },
            { actor: 'Owner', text: 'can send ETH, WETH or USDC to that address right away.' },
            { actor: 'SatelliteFactory', text: '`deployFor()` creates the vault at exactly that address, so whatever was sent is already inside.' },
          ]
        : [
            { actor: 'Owner', text: 'signs `createPlan()` on Base. The registry deploys the plan and emits `SatelliteRequested`.' },
            { actor: 'Reactive', text: 'sees the event on Lasna and sends a callback to the `SatelliteFactory` on Unichain.' },
            { actor: 'SatelliteFactory', text: '`deployFor()` creates the vault with the split and tokens Base committed to.' },
          ],
      note: early
        ? 'An address with no code can still hold ETH and tokens. Creating the vault there keeps every balance.'
        : 'The plan page shows the Unichain vault as **Pending** for a few seconds, until the callback lands.',
      spec: 'one-split-two-chains',
    };
  },
};

const PROOF_SOURCES: Record<string, { from: FlowRoute['from']; hops: FlowHop[]; first: { actor: string; text: string }; relay: boolean }> = {
  'unichain-transfer': {
    from: { party: 'unichain', text: 'WETH or USDC sent on Unichain' },
    hops: [{ chain: 'unichain', label: 'Transfer' }, { chain: 'lasna', label: 'Match the owner' }, { chain: 'base', label: 'heartbeat()' }],
    first: { actor: 'Owner', text: 'sends WETH or USDC from their wallet on Unichain. A swap counts too.' },
    relay: true,
  },
  'base-transfer': {
    from: { party: 'base', text: 'WETH or USDC sent on Base' },
    hops: [{ chain: 'base', label: 'Transfer' }, { chain: 'lasna', label: 'Match the owner' }, { chain: 'base', label: 'heartbeat()' }],
    first: { actor: 'Owner', text: 'sends WETH or USDC from their wallet on Base. A swap counts too.' },
    relay: true,
  },
  'vault-deposit': {
    from: { party: 'unichain', text: 'Deposit into the Unichain vault' },
    hops: [{ chain: 'unichain', label: 'OwnerActive' }, { chain: 'lasna', label: 'Relay' }, { chain: 'base', label: 'heartbeat()' }],
    first: { actor: 'Owner', text: 'deposits into the Unichain vault, which emits `OwnerActive`. Funding fees with `fundCallbacks()` does the same.' },
    relay: true,
  },
  'check-in': {
    from: { party: 'owner', text: 'Check in on the plan page' },
    hops: [{ chain: 'base', label: 'checkIn()' }, { chain: 'base', label: 'New deadline' }],
    first: { actor: 'Owner', text: 'presses **Check in** on the plan page, a direct `checkIn()` on Base. Deposits into the Base vault count the same way.' },
    relay: false,
  },
};

const proofOfLife: Flow = {
  id: 'heartbeat',
  title: 'Proof of life',
  left: {
    label: '/ Activity',
    choices: [
      { id: 'unichain-transfer', label: 'Transfer on Unichain', sub: 'WETH or USDC you send' },
      { id: 'base-transfer', label: 'Transfer on Base', sub: 'WETH or USDC you send' },
      { id: 'vault-deposit', label: 'Deposit on Unichain', sub: 'Into the Unichain vault' },
      { id: 'check-in', label: 'Check in on Base', sub: 'Direct, no Reactive hop' },
    ],
  },
  right: {
    label: '/ Plan state',
    choices: [
      { id: 'active', label: 'Plan active', sub: 'Waiting time restarts' },
      { id: 'claim', label: 'Claim open', sub: 'Claim stopped' },
      { id: 'ignored', label: 'Incoming or plain ETH', sub: 'Not counted', warn: true },
    ],
  },
  resolve(left, right) {
    if (right === 'ignored') {
      return {
        from: { party: 'anyone', text: 'Someone sends to the owner' },
        to: { party: 'lasna', text: 'No match · deadline unchanged' },
        hops: [{ chain: left === 'base-transfer' ? 'base' : 'unichain', label: 'Incoming Transfer' }, { chain: 'lasna', label: 'Not from the owner' }],
        tone: 'warn',
        tags: [{ text: 'Not counted', tone: 'warn' }, { text: 'Only transfers the owner sends' }, { text: 'Plain ETH emits no log' }],
        steps: [
          { actor: 'Reactive', text: 'listens for WETH and USDC `Transfer` logs whose sender is the owner, on Base and Unichain.' },
          { actor: 'Incoming transfer', text: 'names the owner as the receiver, so it never matches.' },
          { actor: 'Plain ETH send', text: 'emits no log at all, so there is nothing to match.' },
        ],
        note: 'Only activity the owner starts counts, so nobody can keep a plan alive by sending the owner dust.',
        spec: 'proof-of-life',
      };
    }
    const source = PROOF_SOURCES[left] ?? PROOF_SOURCES['unichain-transfer'];
    const claim = right === 'claim';
    const steps = [source.first];
    if (source.relay) {
      steps.push({ actor: 'Reactive', text: 'matches it to the plan, at most once every 1/20 of the waiting time, and calls `heartbeat()` on Base.' });
    }
    steps.push(claim
      ? { actor: 'Plan', text: 'is in review, so it closes the claim: back to active, contact confirmations reset, a new waiting time.' }
      : source.relay
        ? { actor: 'Plan', text: 'checks the time is newer than the last proof and not in the future, then restarts the waiting time.' }
        : { actor: 'Plan', text: 'records the check-in with its own clock and restarts the waiting time.' });
    return {
      from: source.from,
      to: { party: 'base', text: claim ? 'Claim stopped · back to active' : 'Waiting time restarts' },
      hops: source.hops,
      tone: 'ok',
      tags: [
        { text: claim ? 'Stops the claim' : 'No check-in needed', tone: 'accent' },
        { text: source.relay ? 'heartbeat(reactive, observedAt, chain, tx)' : 'checkIn(), owner only' },
        { text: source.relay ? 'At most 1 per 1/20 of the wait' : 'Recorded at once' },
      ],
      steps,
      note: claim
        ? 'The first proof of life during a review skips the 1/20 gap. Once the review has ended, nothing can stop the claim.'
        : source.relay
          ? 'Base checks the timestamps itself, so a late or repeated callback can never move the deadline backwards.'
          : 'Checking in from the Unichain vault works too: `SatelliteVault.checkIn()` emits `OwnerActive` and Reactive relays it.',
      spec: claim ? 'claims-and-review' : 'proof-of-life',
    };
  },
};

const claim: Flow = {
  id: 'claim',
  title: 'Claim opens',
  left: {
    label: '/ Trigger',
    choices: [
      { id: 'inactivity', label: 'Waiting time ran out', sub: 'Cron tick on Lasna' },
      { id: 'contacts', label: '2 of 3 contacts confirm', sub: 'confirmWitness() on Base' },
      { id: 'late', label: 'Automation late', sub: 'Anyone can open it', warn: true },
    ],
  },
  right: {
    label: '/ Outcome',
    choices: [
      { id: 'review', label: 'Review period starts', sub: 'Claim open' },
      { id: 'stopped', label: 'Owner checks in', sub: 'Claim stopped' },
    ],
  },
  resolve(left, right) {
    if (right === 'stopped') {
      return {
        from: { party: 'owner', text: 'Owner, during the review' },
        to: { party: 'base', text: 'Claim stopped · back to active' },
        hops: [{ chain: 'base', label: 'checkIn()' }, { chain: 'base', label: 'Claim closed' }],
        tone: 'ok',
        tags: [{ text: 'Stop claim', tone: 'accent' }, { text: 'Before reviewEndsAt' }, { text: 'Confirmations reset' }],
        steps: [
          { actor: 'Owner', text: 'presses **Stop claim**, a `checkIn()` on Base. Any proof of life that reaches Base in time works too.' },
          { actor: 'Plan', text: 'returns to active, clears the contact confirmations and starts a new waiting time.' },
        ],
        note: 'After the review ends, `checkIn()` reverts with `ReviewClosed` and the payout goes ahead.',
        spec: 'claims-and-review',
      };
    }
    if (left === 'contacts') {
      return {
        from: { party: 'contacts', text: 'Two trusted contacts' },
        to: { party: 'base', text: 'Claim open · review starts' },
        hops: [{ chain: 'base', label: 'confirmWitness()' }, { chain: 'base', label: 'Second confirms' }],
        tone: 'ok',
        tags: [{ text: '2 of 3 contacts', tone: 'accent' }, { text: 'Contacts never move funds' }, { text: 'Direct, on Base' }],
        steps: [
          { actor: 'First contact', text: 'confirms on the plan page with `confirmWitness()` while the plan is active.' },
          { actor: 'Second contact', text: 'confirms too. The plan opens the claim at once and starts the review period.' },
        ],
        note: 'A claim opened early still waits out the full review, and the owner can stop it like any other.',
        spec: 'claims-and-review',
      };
    }
    if (left === 'late') {
      return {
        from: { party: 'anyone', text: 'Anyone, after the deadline' },
        to: { party: 'base', text: 'Claim open · review starts' },
        hops: [{ chain: 'base', label: 'triggerPublic()' }, { chain: 'base', label: 'Deadline check' }],
        tone: 'warn',
        tags: [{ text: 'Public fallback', tone: 'warn' }, { text: 'Open the claim' }, { text: 'Same checks as Reactive' }],
        steps: [
          { actor: 'Anyone', text: 'presses **Open the claim** on the plan page, a call to `triggerPublic()` on Base.' },
          { actor: 'Plan', text: 'runs the same deadline check as the Reactive callback, then opens the claim and starts the review period.' },
        ],
        note: 'A call before the deadline, or a second one, changes nothing. Only the plan’s own clock decides.',
        spec: 'fallbacks',
      };
    }
    return {
      from: { party: 'lasna', text: 'Cron tick on Lasna' },
      to: { party: 'base', text: 'Claim open · review starts' },
      hops: [{ chain: 'lasna', label: 'Cron tick' }, { chain: 'lasna', label: 'Deadline passed' }, { chain: 'base', label: 'triggerByInactivity()' }],
      tone: 'ok',
      tags: [{ text: 'No keeper bot', tone: 'accent' }, { text: 'Cron10000 → Cron1000 → Cron100' }, { text: `Recorded run: ${seconds(loopSeconds('claim'))}` }],
      steps: [
        { actor: 'Lasna', text: 'emits a cron tick about every 3 hours, every 18 minutes within 8 hours of a deadline, every 2 minutes in the last 20.' },
        { actor: 'Reactive', text: 'finds the plan’s deadline has passed and calls `triggerByInactivity()` on Base.' },
        { actor: 'Plan', text: 'checks the deadline with its own clock and the plan revision, then opens the claim.' },
      ],
      note: 'A callback for an old revision, or one that lands before the deadline, changes nothing.',
      spec: 'claims-and-review',
    };
  },
};

const payout: Flow = {
  id: 'payout',
  title: 'Home payout',
  left: {
    label: '/ Trigger',
    choices: [
      { id: 'review-ended', label: 'Review ended', sub: 'Cron tick on Lasna' },
      { id: 'late', label: 'Automation late', sub: 'Anyone can finalize', warn: true },
    ],
  },
  right: {
    label: '/ Outcome',
    choices: [
      { id: 'paid', label: 'Every heir paid on Base', sub: 'Distributed emitted' },
      { id: 'deferred', label: 'A transfer fails', sub: 'Kept for that heir', warn: true },
    ],
  },
  resolve(left, right) {
    const late = left === 'late';
    const deferred = right === 'deferred';
    const hops: FlowHop[] = late
      ? [{ chain: 'base', label: 'finalizePublic()' }, { chain: 'base', label: deferred ? 'Deferred' : 'Distributed' }]
      : [{ chain: 'lasna', label: 'Cron tick' }, { chain: 'lasna', label: 'Review ended' }, { chain: 'base', label: 'finalize()' }];
    const start = late
      ? { actor: 'Anyone', text: 'presses **Finalize payout** on the plan page, a call to `finalizePublic()` on Base, once the review is over.' }
      : { actor: 'Reactive', text: 'sees on a cron tick that the review has ended and calls `finalize()` on Base.' };
    const pay = deferred
      ? { actor: 'Plan', text: 'pays every heir. A transfer that fails is kept in the vault under that heir’s address instead of blocking the rest.' }
      : { actor: 'Plan', text: 'pays the bequest first, then each heir, collecting pledged WETH and USDC from the owner’s wallet, and emits `Distributed`.' };
    const steps = [start, pay];
    if (deferred) steps.push({ actor: 'That heir', text: 'withdraws later with `withdrawDeferred(token, to)`, to any address.' });
    return {
      from: late ? { party: 'anyone', text: 'Anyone, after the review' } : { party: 'lasna', text: 'Cron tick on Lasna' },
      to: { party: 'base', text: deferred ? 'Paid · one share kept for its heir' : 'Every heir paid on Base' },
      hops,
      tone: late || deferred ? 'warn' : 'ok',
      tags: [
        late ? { text: 'Public fallback', tone: 'warn' } : { text: 'No claim transaction for heirs', tone: 'accent' },
        deferred ? { text: 'Deferred, not lost', tone: 'warn' } : { text: 'Bequest first, then heirs' },
        { text: late ? 'Same checks as Reactive' : `Recorded run: ${seconds(loopSeconds('payout'))}` },
      ],
      steps,
      note: deferred
        ? 'One heir’s failing transfer, for example a contract that rejects ETH, never holds up anyone else’s share.'
        : 'Heirs pay no gas and sign nothing. Shares are exact fractions, and any rounding leftover goes to the last heir.',
      spec: deferred ? 'fallbacks' : 'payouts',
    };
  },
};

const satellite: Flow = {
  id: 'satellite',
  title: 'Cross-chain payout',
  left: {
    label: '/ Trigger',
    choices: [
      { id: 'distributed', label: 'Distributed on Base', sub: 'The home payout ran' },
      { id: 'failed', label: 'Callback failed', sub: 'Unichain fees ran dry', warn: true },
    ],
  },
  right: {
    label: '/ Outcome',
    choices: [
      { id: 'same', label: 'Same shares on Unichain', sub: 'payout() on the vault' },
      { id: 'pledged', label: 'Pledged USDC included', sub: 'Collected from the wallet' },
    ],
  },
  resolve(left, right) {
    const pledged = right === 'pledged';
    const pay = pledged
      ? { actor: 'SatelliteVault', text: 'collects pledged WETH and USDC from the owner’s Unichain wallet, up to `min(allowance, balance)`, then splits everything.' }
      : { actor: 'SatelliteVault', text: 'pays only if the plan id and `distributionHash` match its own, then pays every heir the same shares.' };
    if (left === 'failed') {
      return {
        from: { party: 'anyone', text: 'Anyone, once fees are topped up' },
        to: { party: 'unichain', text: pledged ? 'Paid on Unichain · pledges included' : 'Same shares paid on Unichain' },
        hops: [{ chain: 'lasna', label: 'retrySatellite()' }, { chain: 'lasna', label: 'Callback again' }, { chain: 'unichain', label: 'payout()' }],
        tone: 'warn',
        tags: [{ text: 'Public fallback', tone: 'warn' }, { text: 'retrySatellite(plan)' }, { text: 'Pays out once' }],
        steps: [
          { actor: 'Anyone', text: 'tops up the Unichain vault’s fee reserve with **Fund fees** (`fundCallbacks()`), so its callback debt clears.' },
          { actor: 'Anyone', text: 'calls `retrySatellite(plan)` on Lasna. It reverts while the plan is still live.' },
          pay,
        ],
        note: 'The vault pays out once. A second callback for the same payout finds it already distributed and does nothing.',
        spec: 'fallbacks',
      };
    }
    return {
      from: { party: 'base', text: 'Distributed on Base' },
      to: { party: 'unichain', text: pledged ? 'Paid on Unichain · pledges included' : 'Same shares paid on Unichain' },
      hops: [{ chain: 'base', label: 'Distributed' }, { chain: 'lasna', label: 'Same plan, same hash' }, { chain: 'unichain', label: 'payout()' }],
      tone: 'ok',
      tags: [
        { text: `${PAYOUT_GAP} s after Base`, tone: 'accent' },
        { text: pledged ? 'min(allowance, balance)' : 'distributionHash must match' },
        { text: 'No claim on Unichain' },
      ],
      steps: [
        { actor: 'Plan', text: 'pays on Base and emits `Distributed` with the split’s `distributionHash`.' },
        { actor: 'Reactive', text: 'sees it on Lasna and calls `payout()` on the linked Unichain vault.' },
        pay,
      ],
      note: `In the recorded run, heirs were paid on Unichain ${PAYOUT_GAP} seconds after Base.`,
      spec: pledged ? 'deposit-or-pledge' : 'payouts',
    };
  },
};

export const FLOWS: Flow[] = [vault, proofOfLife, claim, payout, satellite];
