// The docs text, as data. The reader renders it, Copy Markdown joins it, search filters it and the tests check it.
// Inline text uses the small Markdown subset in inline.ts. Function and constant names were checked against
// contracts/src on 2026-12-04.
import { addressUrl, networks, transactionUrl } from '../../lib/pusaka/chains';
import { shortAddress } from '../../lib/format';
import { REPO_URL } from '../../lib/links';
import { planPath } from '../../lib/pusaka/paths';
import { recordedLoops, recordedPlan } from '../../lib/pusaka/recordedDemo';
import type { Network } from '../../lib/pusaka/types';
import { CONTRACTS, LOOP_ORDER, LOOP_TITLES, PAYOUT_GAP, PROXIES, RUN_EVENTS, RUN_START, clock, percent, recordedParts } from './evidence';
import { mapLinks, plainText } from './inline';

export type VisualId =
  | 'setup-steps' | 'split' | 'heartbeat-clock' | 'claim-states' | 'cron-cadence' | 'payout-fanout'
  | 'deposit-pledge' | 'fallbacks' | 'contracts' | 'recorded-run';

export type Block =
  | { kind: 'p'; text: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'steps'; items: string[] }
  | { kind: 'checks'; items: { ok: boolean; text: string }[] }
  | { kind: 'note'; text: string }
  | { kind: 'table'; head: string[]; rows: string[][] }
  | { kind: 'code'; label: string; lang: string; code: string }
  /** A drawing from visuals.tsx; `md` is what Copy Markdown and search use in its place. */
  | { kind: 'visual'; visual: VisualId; md: string };

export interface Section { id: string; title: string; blocks: Block[] }

export interface Chapter {
  id: string;
  num: string;
  /** short name for the contents and the sidebar */
  title: string;
  heading: string;
  summary: string;
  /** one line for the contents list */
  blurb: string;
  sections: Section[];
}

const short = (address: string) => shortAddress(address, 6, 4);
const addressLink = (chain: keyof typeof networks, address: `0x${string}`) =>
  `[\`${short(address)}\`](${addressUrl(chain, address)})`;
const txLink = (hop: { chain: keyof typeof networks; hash: `0x${string}` }) =>
  `[${networks[hop.chain].label}](${transactionUrl(hop.chain, hop.hash)})`;
const andList = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);
const tableMarkdown = (head: string[], rows: string[][]) => blockMarkdown({ kind: 'table', head, rows });

// ---------------------------------------------------------------- what the drawings say
// visuals.tsx draws these. The same words become each drawing's Markdown, for Copy Markdown and search.

/** The setup wizard, one step at a time. */
export const SETUP_STEPS = [
  {
    title: 'Heirs and shares',
    text: 'Add up to 12 heirs by address, with an optional name that stays in your browser. Split the estate equally, set custom shares that add up to 100%, or describe the family and let the **faraid** template work out each share, for up to 10 heirs.',
  },
  {
    title: 'Safety and timing',
    text: 'Name three trusted contacts: two of them together can open a claim early, but they can never move funds. Then pick a waiting time, how long you must stay inactive before a claim can open, and a review period, how long a claim stays open before the payout.',
  },
  {
    title: 'Review and fund',
    text: 'One Base transaction creates the plan, funds the Base vault, sets aside a fee reserve for Reactive’s callbacks and fixes the address of your Unichain vault. A wallet can have one active plan at a time.',
  },
];

/** The key under the proof-of-life clock, one line per numbered pin. */
export const CLOCK_NOTES = [
  'You are active. Reactive sends a heartbeat and the waiting time starts again.',
  'For one twentieth of the waiting time, Reactive sends no second heartbeat. It still notes activity in the gap and waits for it before opening a claim.',
  'Your next activity after the gap sends another heartbeat. The waiting time restarts and the old deadline no longer counts.',
  'The deadline. If no activity reaches the plan before it, a claim can open.',
];

export type PlanState = 'active' | 'claim' | 'paid' | 'closed';

/** The plan's four states by the names the app shows, with the name each has in `PusakaPlan`. */
export const PLAN_STATES: Record<PlanState, { name: string; code: string; sub: string }> = {
  active: { name: 'Active', code: 'Active', sub: 'The waiting time runs' },
  claim: { name: 'Claim open', code: 'Triggered', sub: 'The review period runs' },
  paid: { name: 'Paid out', code: 'Distributed', sub: 'Final' },
  closed: { name: 'Closed', code: 'Cancelled', sub: 'Final' },
};

export type PlanMoveId = 'opens' | 'stops' | 'pays' | 'closes';

/** Every way a plan moves from one state to another. */
export const PLAN_MOVES: { id: PlanMoveId; from: PlanState; to: PlanState; text: string }[] = [
  { id: 'opens', from: 'active', to: 'claim', text: 'The deadline passes, or 2 of 3 trusted contacts confirm.' },
  { id: 'stops', from: 'claim', to: 'active', text: 'The owner is active before the review ends.' },
  { id: 'pays', from: 'claim', to: 'paid', text: 'The review ends and `finalize()` pays every heir.' },
  { id: 'closes', from: 'active', to: 'closed', text: 'The owner closes the plan with `cancel()`.' },
];

/** How often Reactive's cron ticks, by how far away the next deadline is (`SLOW_WINDOW` and `FAST_WINDOW`). */
export const CRON_STEPS = [
  { when: 'More than 8 hours away', every: '3 hours', short: '3 h', cron: 'Cron10000' },
  { when: 'Within 8 hours', every: '18 minutes', short: '18 min', cron: 'Cron1000' },
  { when: 'Within the last 20 minutes', every: '2 minutes', short: '2 min', cron: 'Cron100' },
];

/** Deposit or pledge, compared aspect by aspect. */
export const HOLDINGS = {
  ways: { deposit: { name: 'Deposit', assets: 'ETH' }, pledge: { name: 'Pledge', assets: 'WETH or USDC' } },
  rows: [
    { aspect: 'Where it sits', deposit: 'In the vault, ready for the payout.', pledge: 'In your wallet. The app asks you to approve the vault instead of moving it.' },
    { aspect: 'Proof of life', deposit: 'A deposit counts.', pledge: 'Approving does not. Spending it counts, like any outgoing transfer.' },
    { aspect: 'Taking it back', deposit: 'Withdraw it while the plan is active.', pledge: 'Spend it, or revoke the approval, at any time.' },
    { aspect: 'At the payout', deposit: 'Split between the heirs with the rest of the estate.', pledge: 'The vault collects the smaller of the approval and your balance, and splits it. A revoked or failing pledge is skipped and never blocks the payout.' },
  ],
};

export type Helper = 'Anyone' | 'Owner' | 'Reactive' | 'That heir';

/** The public way forward for every automatic step. */
export const FALLBACKS: { stall: string; who: Helper; call: string; chains: Network[]; where: string; button?: string }[] = [
  { stall: 'The claim does not open after the deadline', who: 'Anyone', call: 'triggerPublic()', chains: ['base'], where: 'on Base', button: 'Open the claim' },
  { stall: 'The payout does not run after the review', who: 'Anyone', call: 'finalizePublic()', chains: ['base'], where: 'on Base', button: 'Finalize payout' },
  { stall: 'The Unichain payout callback fails', who: 'Anyone', call: 'retrySatellite(plan)', chains: ['lasna'], where: 'on Lasna' },
  { stall: 'The vault callback never arrives', who: 'Owner', call: 'SatelliteFactory.createVault()', chains: ['unichain'], where: 'on Unichain' },
  { stall: 'A plan event misses Lasna', who: 'Reactive', call: 'syncPlan()', chains: ['base'], where: 'on Base, on a later tick' },
  { stall: 'Transfers stop counting', who: 'Anyone', call: 'repairSubscriptions(plan)', chains: ['lasna'], where: 'on Lasna' },
  { stall: 'A transfer to an heir fails', who: 'That heir', call: 'withdrawDeferred()', chains: ['base', 'unichain'], where: 'on the vault' },
];

const SPLIT = recordedParts();
const PAID = { base: recordedLoops.payout.callback, unichain: recordedLoops.satellite.callback };

const visuals = {
  setup: SETUP_STEPS.map((step, index) => `${index + 1}. **${step.title}.** ${step.text}`).join('\n'),
  split: `In the recorded plan, a ${percent(SPLIT[0].share)} bequest is paid first. Then faraid splits the rest: ${andList(SPLIT.slice(1).map((part) => `${part.label.toLowerCase()} ${percent(part.share)}`))} of the estate.`,
  clock: CLOCK_NOTES.map((note, index) => `${index + 1}. ${note}`).join('\n'),
  states: PLAN_MOVES.map((move) => `- **${PLAN_STATES[move.from].name}** → **${PLAN_STATES[move.to].name}**: ${move.text}`).join('\n'),
  cron: tableMarkdown(['Next deadline', 'Cron', 'A tick about every'], CRON_STEPS.map((step) => [step.when, `\`${step.cron}\``, step.every])),
  fanout: `In the recorded run, Base paid every heir at ${clock(PAID.base.timestamp - RUN_START)} and Unichain paid the same shares ${PAYOUT_GAP} seconds later: ${txLink(PAID.base)}, ${txLink(PAID.unichain)}.`,
  holdings: tableMarkdown(
    ['', `**${HOLDINGS.ways.deposit.name}** ${HOLDINGS.ways.deposit.assets}`, `**${HOLDINGS.ways.pledge.name}** ${HOLDINGS.ways.pledge.assets}`],
    HOLDINGS.rows.map((row) => [row.aspect, row.deposit, row.pledge]),
  ),
  fallbacks: tableMarkdown(['If this stalls', 'Who', 'Call'], FALLBACKS.map((row) => [
    row.stall, row.who, `\`${row.call}\` ${row.where}${row.button ? `, the **${row.button}** button` : ''}`,
  ])),
  contracts: [
    tableMarkdown(['Contract', 'Network', 'Address'], CONTRACTS.map(({ name, chain, address, note }) => [`**${name}**: ${note}`, networks[chain].label, addressLink(chain, address)])),
    `Callback proxies: ${andList(PROXIES.map(({ chain, address }) => `${networks[chain].label} ${addressLink(chain, address)}`))}.`,
  ].join('\n\n'),
  run: RUN_EVENTS.map((event) => `- **${clock(event.at)}** ${event.label}: ${txLink(event)}`).join('\n'),
};

export const CHAPTERS: Chapter[] = [
  {
    id: 'guide',
    num: '01',
    title: 'Guide',
    heading: 'Using Pusaka, start to finish',
    summary: 'Set the plan up once on Base. Ordinary activity keeps it waiting, a claim opens only after a long silence, and a review period always comes before heirs are paid on both chains.',
    blurb: 'Create a plan, keep it waiting with everyday activity, and see how claims, reviews and payouts work.',
    sections: [
      {
        id: 'create-a-plan',
        title: 'Create a plan',
        blocks: [
          { kind: 'p', text: 'The setup wizard has three steps and ends with one transaction on Base Sepolia. You never have to sign anything on Unichain.' },
          { kind: 'visual', visual: 'setup-steps', md: visuals.setup },
          { kind: 'p', text: 'You can add a **bequest** to anyone, up to one third of the estate. It is paid first and the heirs split the rest. Each heir must receive at least 0.01% of the estate. Shares are stored as exact fractions, and any rounding leftover goes to the last heir.' },
          { kind: 'visual', visual: 'split', md: visuals.split },
          { kind: 'p', text: 'Both periods must be at least 60 seconds. **Quick test timing** sets 2 minutes of waiting and 1 minute of review for testing. Keep **Link a Unichain Sepolia vault** on to get a second vault with the same split.' },
          { kind: 'note', text: 'After you sign, the plan page shows the Unichain vault as **Pending** for a few seconds, until Reactive creates it. You can send funds to that address right away; anything sent early is kept.' },
          { kind: 'p', text: 'Then share each heir’s link from the plan page, or let heirs find the plan under [Plans for me](/for-me), and live normally: [ordinary activity keeps the plan waiting](#proof-of-life).' },
        ],
      },
      {
        id: 'proof-of-life',
        title: 'Proof of life',
        blocks: [
          { kind: 'p', text: 'Pusaka asks for no regular check-ins. Activity you already do keeps the plan waiting, on either chain.' },
          {
            kind: 'checks',
            items: [
              { ok: true, text: 'An outgoing WETH or USDC transfer from your wallet on Base Sepolia or Unichain Sepolia. Swaps and spending through an approval count too.' },
              { ok: true, text: 'A deposit into either vault, or adding to its fee reserve.' },
              { ok: true, text: 'The **Check in** button on the plan page, on either chain.' },
              { ok: false, text: 'Incoming transfers. Anyone can send you tokens.' },
              { ok: false, text: 'Plain ETH sent to another address. It emits no log, so use Check in instead.' },
              { ok: false, text: 'Tokens outside the allowlist, transfers into your own vaults, and the payout collecting your pledged tokens.' },
            ],
          },
          { kind: 'p', text: 'Reactive watches the allowlisted tokens and your vaults on both chains. When it sees your activity, it calls `heartbeat()` on the Base plan, which restarts the waiting time from the moment of the activity. Base checks the timestamp itself, so a late or repeated callback can never move the deadline backwards.' },
          { kind: 'p', text: 'To keep fees low, Reactive sends at most one heartbeat per twentieth of the waiting time. That gap is never shorter than one minute (`MIN_HEARTBEAT_INTERVAL`) or longer than one day (`MAX_HEARTBEAT_INTERVAL`). Activity inside the gap still postpones the next inactivity check, and during an open claim the first proof of life skips the gap.' },
          { kind: 'visual', visual: 'heartbeat-clock', md: visuals.clock },
          { kind: 'p', text: '**Check in** on Base calls `PusakaPlan.checkIn()` directly, with no Reactive hop, and so does a deposit into the Base vault. On Unichain, `SatelliteVault.checkIn()` and deposits emit `OwnerActive`, and Reactive relays it to Base like a transfer.' },
          { kind: 'note', text: 'Each hop appears on the plan’s [Activity](/activity) page with its transaction on every chain.' },
        ],
      },
      {
        id: 'claims-and-review',
        title: 'Claims and review',
        blocks: [
          { kind: 'p', text: 'A claim is the plan’s way of saying the owner may be gone. It never pays at once: a review period always comes first.' },
          {
            kind: 'list',
            items: [
              '**Inactivity.** A scheduled Reactive tick finds the waiting time has passed and calls `triggerByInactivity()` on Base.',
              '**Trusted contacts.** Two of the three contacts confirm on the plan page with `confirmWitness()` while the plan is active. The claim opens with the second confirmation.',
            ],
          },
          { kind: 'visual', visual: 'claim-states', md: visuals.states },
          { kind: 'p', text: 'Reactive checks deadlines on one cron for every plan. It ticks rarely while the next deadline is far away, so waiting costs little, and more often as the deadline gets close.' },
          { kind: 'visual', visual: 'cron-cadence', md: visuals.cron },
          { kind: 'p', text: 'While a claim is open, the owner can stop it with **Stop claim** (a check-in) or with any proof of life that reaches Base before the review ends. The plan then returns to active, contact confirmations reset and the waiting time starts again.' },
          { kind: 'p', text: 'When the review ends, the next tick asks the plan to pay out. Once the review has ended, the claim can no longer be stopped.' },
          { kind: 'note', text: 'If automation is ever late, anyone can press **Open the claim** after the deadline (`triggerPublic()`), or finalize the payout after the review (`finalizePublic()`). Both calls check the same timestamps as Reactive’s callbacks.' },
          { kind: 'p', text: 'While the plan is active, the owner can close it with `cancel()` and withdraw the funds. Closing also releases the Unichain vault for withdrawals there.' },
        ],
      },
      {
        id: 'payouts',
        title: 'Payouts',
        blocks: [
          { kind: 'p', text: 'When the review ends, both chains pay the same heirs in the same shares, a few seconds apart.' },
          {
            kind: 'steps',
            items: [
              '**Base pays first.** A Reactive tick calls `finalize()`. The Base vault pays every heir and emits `Distributed`.',
              '**Unichain follows.** Reactive sees `Distributed` and calls `payout()` on the Unichain vault, which pays the same shares.',
            ],
          },
          { kind: 'visual', visual: 'payout-fanout', md: visuals.fanout },
          { kind: 'p', text: 'Each vault pays the ETH it holds, tokens deposited into it and tokens pledged from the owner’s wallet. The bequest is taken first, then the heirs split the rest.' },
          { kind: 'p', text: 'Heirs do nothing. Payments arrive at the addresses in the plan, with no gas, no wallet connection and no claim transaction. To follow a plan, an heir can open the link the owner shared, or connect a wallet and open [Plans for me](/for-me). The heir page shows the expected or received amount on each chain.' },
          { kind: 'note', text: 'If a transfer to an heir fails, for example because the address is a contract that rejects ETH, the vault records the amount as deferred and the heir withdraws it later with `withdrawDeferred()`. One failing heir never blocks the others.' },
        ],
      },
      {
        id: 'lost-wallet',
        title: 'A backup for a lost wallet',
        blocks: [
          { kind: 'p', text: 'The same plan can rescue your own funds. Create a plan whose only heir is a second wallet you own, with its recovery phrase kept somewhere else. If you lose the first wallet, it goes quiet, and after the waiting time and the review period both vaults pay the backup wallet.' },
          { kind: 'p', text: 'Pledged WETH and USDC are rescued too, although they never left the lost wallet. The pledge is an allowance granted while you still had the keys, and at payout each vault collects the smaller of that allowance and your balance with `transferFrom`. Nobody has to sign for the lost wallet again.' },
          {
            kind: 'checks',
            items: [
              { ok: true, text: 'A lost or forgotten recovery phrase: the wallet goes silent, so the plan pays out.' },
              { ok: false, text: 'A stolen key. Whoever holds it can withdraw from the vaults and `cancel()` the plan, and every transfer they send restarts the waiting time.' },
              { ok: false, text: 'Assets outside the plan: NFTs, other tokens, and anything not deposited or pledged.' },
            ],
          },
          { kind: 'note', text: 'Recovery takes the whole waiting time plus the review period. A wallet has one active plan at a time, so a backup plan replaces a family plan; the backup wallet can hold its own plan for the family.' },
        ],
      },
    ],
  },
  {
    id: 'built',
    num: '02',
    title: 'How it’s built',
    heading: 'Three chains, one plan',
    summary: 'The plan and its first vault live on Base. Reactive Lasna watches Base and Unichain and sends every callback. The Unichain vault is a satellite that pays the same split.',
    blurb: 'The plan’s states, the five Reactive loops, and how one split is enforced on two chains.',
    sections: [
      {
        id: 'plan-lifecycle',
        title: 'Plan lifecycle',
        blocks: [
          { kind: 'p', text: 'Each plan is a `PusakaPlan` contract on Base, created through `PusakaRegistry.createPlan()`. It is always in one of four states, and every change bumps a revision number that Reactive’s callbacks must match.' },
          {
            kind: 'table',
            head: ['State', 'What it means', 'What comes next'],
            rows: [
              ['**Active**', 'Waiting. Proof of life restarts the waiting time.', 'A claim opens after the deadline or with two contact confirmations. The owner can `cancel()`.'],
              ['**Claim open** (`Triggered`)', 'The review period runs.', 'Proof of life before the review ends returns the plan to Active. After the review, `finalize()` pays out.'],
              ['**Paid out** (`Distributed`)', 'Every heir was paid on Base. Final.', 'Reactive pays the Unichain vault with `payout()`.'],
              ['**Closed** (`Cancelled`)', 'The owner closed the plan. Final.', 'The owner withdraws, and Reactive releases the Unichain vault with `release()`.'],
            ],
          },
          { kind: 'p', text: 'Reactive keeps its own copy of each plan’s state on Lasna, built from the plan’s events. Each callback carries the revision it was based on, so a late or repeated callback changes nothing. If a lifecycle event ever misses Lasna, a later tick asks the plan to restate itself with `syncPlan()`.' },
        ],
      },
      {
        id: 'five-loops',
        title: 'Five loops',
        blocks: [
          { kind: 'p', text: 'Each loop starts with an event on one chain, runs on Reactive Lasna and ends with a callback. The [Loop Explorer](#loop-explorer) at the top of this page draws each one, and the [recorded run](#recorded-run) links every hop.' },
          {
            kind: 'table',
            head: ['Loop', 'Starts with', 'Callback'],
            rows: [
              ['**Vault on Unichain**', '`SatelliteRequested` from `createPlan()` on Base', '`SatelliteFactory.deployFor()` on Unichain'],
              ['**Proof of life**', 'An outgoing WETH or USDC `Transfer`, or `OwnerActive` from the Unichain vault', '`PusakaPlan.heartbeat()` on Base'],
              ['**Claim opens**', 'A cron tick on Lasna after the deadline', '`PusakaPlan.triggerByInactivity()` on Base'],
              ['**Home payout**', 'A cron tick on Lasna after the review', '`PusakaPlan.finalize()` on Base'],
              ['**Cross-chain payout**', '`Distributed` on Base', '`SatelliteVault.payout()` on Unichain'],
            ],
          },
          { kind: 'p', text: 'Callbacks arrive through each chain’s callback proxy. The plan and the vaults accept them only from that proxy, and only when they come from the Pusaka contract on Lasna.' },
        ],
      },
      {
        id: 'one-split-two-chains',
        title: 'One split, two chains',
        blocks: [
          { kind: 'p', text: 'Registration hashes the heirs, their weights and the bequest into a `distributionHash`. The Unichain vault’s address comes from CREATE2 over the plan id, that hash and the token list, so Base knows the address before the vault exists, and only a vault with the committed split can ever live there.' },
          { kind: 'p', text: 'When Base pays out, Reactive passes the plan id and the `distributionHash` to `SatelliteVault.payout()`. The vault checks both against its own before paying, so Unichain pays exactly the shares Base paid.' },
          { kind: 'note', text: 'If Reactive’s `deployFor()` callback never arrives, the owner can create the vault with `SatelliteFactory.createVault()`. It lands at the same address, and a late callback then does nothing.' },
        ],
      },
    ],
  },
  {
    id: 'tokens',
    num: '03',
    title: 'Tokens & fees',
    heading: 'What the vaults hold, and who pays for callbacks',
    summary: 'Native ETH has to sit in a vault. WETH and USDC can stay in your wallet until a payout actually runs. Callbacks are paid from each vault’s fee reserve, and Reactive’s own work by the Pusaka contract on Lasna.',
    blurb: 'Deposits and pledges, the fee reserve behind every callback, and what Reactive itself costs.',
    sections: [
      {
        id: 'deposit-or-pledge',
        title: 'Deposit or pledge',
        blocks: [
          { kind: 'p', text: 'Funds reach a payout in one of two ways.' },
          { kind: 'visual', visual: 'deposit-pledge', md: visuals.holdings },
          { kind: 'p', text: 'The allowlisted tokens are WETH (`0x4200…0006`) and Circle’s test USDC, on each chain.' },
        ],
      },
      {
        id: 'callback-fees',
        title: 'Callback fees',
        blocks: [
          { kind: 'p', text: 'Reactive’s callbacks into a vault are paid from that vault’s fee reserve at the chain’s callback proxy. Registration sets aside a reserve for the Base vault. Use **Fund fees** on the plan page (`fundCallbacks()`) to top up either vault; the Unichain reserve can be funded before the vault exists.' },
          { kind: 'note', text: 'If a reserve runs out, fees can draw on the vault’s own ETH. The plan page warns when a reserve is low, so keep both funded to protect the estate.' },
          {
            kind: 'table',
            head: ['Chain', 'Callback proxy'],
            rows: PROXIES.map(({ chain, address }) => [networks[chain].label, addressLink(chain, address)]),
          },
        ],
      },
      {
        id: 'reactive-costs',
        title: 'Reactive’s own costs',
        blocks: [
          { kind: 'p', text: 'Reactive’s own work on Lasna is paid in lREACT by the Pusaka contract. It stays cheap while idle by using the slowest cron that still meets the next deadline, and stops ticking when no plans are left to watch.' },
          {
            kind: 'list',
            items: [
              '**Rate-limited heartbeats.** At most one per twentieth of the waiting time, so a busy wallet does not cost more.',
              '**One cron for every plan.** Each tick works through the plans whose deadlines are due, a few at a time.',
              '**Settled plans cost nothing.** After the payout or a close, Reactive drops the plan’s subscriptions and scheduled checks.',
            ],
          },
          { kind: 'p', text: 'The plan page shows whether Reactive picked the plan up, which cron is running and the Lasna fee balance. If that balance runs low, anyone can top it up on Reactscan, and anyone can restore a stopped watch with `repairSubscriptions()`.' },
        ],
      },
    ],
  },
  {
    id: 'safety',
    num: '04',
    title: 'Safety & limits',
    heading: 'Reactive nudges, the plan decides',
    summary: 'Every rule that matters is checked on-chain by the plan itself. If automation stops, anyone can move a plan forward, and the same checks still apply.',
    blurb: 'What the contracts guarantee, the public fallback for every automatic step, and the limits.',
    sections: [
      {
        id: 'safety-by-design',
        title: 'Safety by design',
        blocks: [
          {
            kind: 'list',
            items: [
              '**No early or double payout.** Every callback is checked against the plan’s own timestamps and revision, so a late, early or repeated callback changes nothing.',
              '**The owner has the last word.** A check-in or any proof of life during the review cancels the claim. Trusted contacts can only start a review, never move funds.',
              '**One split on two chains.** The Unichain vault’s address commits to the plan and its split. Only a vault with the split committed on Base can live there, and each cross-chain callback checks it again.',
              '**Proof of life can’t be faked.** Only allowlisted tokens and the plan’s own vaults are watched, and only outgoing activity from the owner counts.',
              '**Plans come from one registry.** Reactive only follows plans registered through `PusakaRegistry`.',
            ],
          },
        ],
      },
      {
        id: 'fallbacks',
        title: 'If something stalls',
        blocks: [
          { kind: 'p', text: 'Reactive is the fast path, never the only one. Each automatic step has a public call with the same checks.' },
          { kind: 'visual', visual: 'fallbacks', md: visuals.fallbacks },
        ],
      },
      {
        id: 'limits',
        title: 'Limits',
        blocks: [
          {
            kind: 'list',
            items: [
              'At least 60 seconds each for the waiting time and the review period (`MIN_INACTIVITY_PERIOD`, `MIN_REVIEW_PERIOD`).',
              'Up to 12 heirs, or 10 with the faraid template, a bequest of at most one third, and at least 0.01% of the estate per heir.',
              'One active plan per wallet.',
              'Proof of life counts WETH and USDC transfers, deposits and check-ins. Plain ETH transfers emit no log.',
              'These are testnet contracts on Base Sepolia, Unichain Sepolia and Reactive Lasna. Use test funds only.',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'evidence',
    num: '05',
    title: 'Evidence',
    heading: 'Verified contracts and a recorded run',
    summary: 'Every contract is verified on Sourcify, and every loop has a recorded run you can open in the explorers.',
    blurb: 'Contract addresses on all three chains, the recorded testnet run, and how to run it yourself.',
    sections: [
      {
        id: 'deployed-contracts',
        title: 'Deployed contracts',
        blocks: [
          { kind: 'visual', visual: 'contracts', md: visuals.contracts },
        ],
      },
      {
        id: 'recorded-run',
        title: 'The recorded run',
        blocks: [
          { kind: 'p', text: `A faraid split between a wife, a son, a daughter and a mother, with a 10% bequest, a 180-second waiting time and a 120-second review. ETH and pledged USDC were paid on both chains. [Open the recorded plan](${planPath(recordedPlan)}).` },
          { kind: 'visual', visual: 'recorded-run', md: visuals.run },
          { kind: 'p', text: 'Every hop of every loop, on each chain:' },
          {
            kind: 'table',
            head: ['Loop', 'Origin', 'Reactive', 'Callback'],
            rows: LOOP_ORDER.map((loop) => {
              const trace = recordedLoops[loop];
              return [`**${LOOP_TITLES[loop]}**`, txLink(trace.origin), txLink(trace.reactive), txLink(trace.callback)];
            }),
          },
        ],
      },
      {
        id: 'run-locally',
        title: 'Run it locally',
        blocks: [
          { kind: 'p', text: 'Install Git, Foundry (`forge` and `cast`) and Node.js 22.12 or newer with npm. From the repository root, fetch the pinned contract dependencies, then build and test the contracts.' },
          { kind: 'code', label: 'Contracts', lang: 'sh', code: 'git submodule update --init\ncd contracts\nforge build\nforge test' },
          { kind: 'p', text: 'Then start the app and open the URL Vite prints. Without a registry address it runs as a demo; to read live plans, create `app/.env` with the public testnet addresses first.' },
          { kind: 'code', label: 'App', lang: 'sh', code: 'cd app\nnpm install\nnpm run dev' },
          {
            kind: 'code',
            label: 'app/.env',
            lang: 'dotenv',
            code: [
              `VITE_REGISTRY_ADDRESS=${CONTRACTS[0].address}`,
              `VITE_SATELLITE_FACTORY_ADDRESS=${CONTRACTS[3].address}`,
              `VITE_REACTIVE_ADDRESS=${CONTRACTS[5].address}`,
              'VITE_REGISTRY_BLOCK=66882845',
            ].join('\n'),
          },
          { kind: 'p', text: `The [README](${REPO_URL}#readme) covers deploying your own contracts and funding callbacks.` },
        ],
      },
    ],
  },
];

export const SECTIONS = CHAPTERS.flatMap((chapter) => chapter.sections.map((section) => ({ ...section, chapter })));

/** The element id a location hash points at, or '' when there is none or it is not valid percent-encoding. */
export function idFromHash(hash: string) {
  try {
    return decodeURIComponent(hash.replace(/^#/, ''));
  } catch {
    return '';
  }
}

/** The section a location hash points at, if it points at one. */
export function sectionFromHash(hash: string) {
  const id = idFromHash(hash);
  return SECTIONS.some((section) => section.id === id) ? id : null;
}

// ---------------------------------------------------------------- Markdown

function blockMarkdown(block: Block): string {
  switch (block.kind) {
    case 'p': return block.text;
    case 'note': return `> ${block.text}`;
    case 'list': return block.items.map((item) => `- ${item}`).join('\n');
    case 'steps': return block.items.map((item, index) => `${index + 1}. ${item}`).join('\n');
    case 'checks': return block.items.map(({ ok, text }) => `- ${ok ? '✓' : '✗'} ${text}`).join('\n');
    case 'table': {
      const row = (cells: string[]) => `| ${cells.map((cell) => cell.replaceAll('|', '\\|')).join(' | ')} |`;
      return [row(block.head), row(block.head.map(() => '---')), ...block.rows.map(row)].join('\n');
    }
    case 'code': return `\`\`\`${block.lang}\n${block.code}\n\`\`\``;
    case 'visual': return block.md;
  }
}

/** One part of the docs as Markdown. `resolve` rewrites link targets, e.g. to absolute URLs. */
export function chapterMarkdown(chapter: Chapter, resolve: (href: string) => string = (href) => href) {
  const parts = [`# ${chapter.num} · ${chapter.title}: ${chapter.heading}`, chapter.summary];
  for (const section of chapter.sections) {
    parts.push(`## ${section.title}`, ...section.blocks.map(blockMarkdown));
  }
  return mapLinks(parts.join('\n\n'), resolve) + '\n';
}

// ---------------------------------------------------------------- search

function blockText(block: Block): string {
  switch (block.kind) {
    case 'p': case 'note': return plainText(block.text);
    case 'list': case 'steps': return block.items.map(plainText).join(' ');
    case 'checks': return block.items.map((item) => plainText(item.text)).join(' ');
    case 'table': return [...block.head, ...block.rows.flat()].map(plainText).join(' ');
    case 'code': return `${block.label} ${block.code}`;
    case 'visual': return plainText(block.md);
  }
}

const normalize = (text: string) => text.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ');

const sectionText = new Map(SECTIONS.map((section) => [
  section.id,
  normalize(`${section.title} ${section.blocks.map(blockText).join(' ')}`),
]));
const chapterText = new Map(CHAPTERS.map((chapter) => [
  chapter.id,
  normalize(`${chapter.title} ${chapter.heading} ${chapter.summary}`),
]));

/**
 * The section ids that match every word of the query, or null when the query is empty. A part whose own title or
 * summary matches shows all its sections.
 */
export function matchSections(query: string): Set<string> | null {
  const words = normalize(query).trim().split(' ').filter(Boolean);
  if (words.length === 0) return null;
  const hit = (text: string) => words.every((word) => text.includes(word));
  const found = new Set<string>();
  for (const chapter of CHAPTERS) {
    const own = chapter.sections.filter((section) => hit(sectionText.get(section.id) ?? ''));
    const sections = own.length === 0 && hit(chapterText.get(chapter.id) ?? '') ? chapter.sections : own;
    for (const section of sections) found.add(section.id);
  }
  return found;
}
