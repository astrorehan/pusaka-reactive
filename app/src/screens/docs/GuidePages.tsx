import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Check, X } from 'lucide-react';
import { ChainBadge } from '../../components/ChainMark';
import { addressUrl, callbackProxies, networks, transactionUrl } from '../../lib/pusaka/chains';
import { REPO_URL } from '../../lib/links';
import { planPath } from '../../lib/pusaka/paths';
import { recordedLoops, recordedPlan } from '../../lib/pusaka/recordedDemo';
import type { Network } from '../../lib/pusaka/types';
import type { Address } from 'viem';

function Head({ title, lead }: { title: string; lead: ReactNode }) {
  return (
    <header className="dx-head">
      <h1>{title}</h1>
      <p className="dx-lead">{lead}</p>
    </header>
  );
}

function Note({ children }: { children: ReactNode }) {
  return <p className="dx-note">{children}</p>;
}

function Yes({ children }: { children: ReactNode }) {
  return <li><span className="dx-mark dx-mark--yes" aria-label="Counts"><Check /></span><span>{children}</span></li>;
}

function No({ children }: { children: ReactNode }) {
  return <li><span className="dx-mark dx-mark--no" aria-label="Does not count"><X /></span><span>{children}</span></li>;
}

function Ext({ href, children }: { href: string; children: ReactNode }) {
  return <a className="dx-ext" href={href} target="_blank" rel="noreferrer">{children} <ArrowUpRight aria-hidden /></a>;
}

export function CreatePlanPage() {
  return (
    <>
      <Head title="Create a plan" lead="The setup wizard has three steps and ends with one transaction on Base Sepolia. You never have to sign anything on Unichain." />
      <section>
        <h2>1. Heirs and shares</h2>
        <p>Add up to 12 heirs by address, with an optional name that stays in your browser. Then choose how the estate is split:</p>
        <ul className="dx-list">
          <li><strong>Equal</strong>: every heir receives the same share.</li>
          <li><strong>Custom shares</strong>: you set each heir’s percentage. They must add up to 100%.</li>
          <li><strong>Faraid</strong>: describe the family and the Islamic inheritance template works out each share, for up to 10 heirs.</li>
        </ul>
        <p>You can add a <strong>bequest</strong> to anyone, up to one third of the estate. It is paid first and the heirs split the rest. Each heir must receive at least 0.01% of the estate. Shares are stored as exact fractions, and any rounding leftover goes to the last heir.</p>
      </section>
      <section>
        <h2>2. Safety and timing</h2>
        <ul className="dx-list">
          <li><strong>Three trusted contacts.</strong> Two of them together can open a claim early. They can never move funds.</li>
          <li><strong>Waiting time.</strong> How long you must stay inactive before a claim can open.</li>
          <li><strong>Review period.</strong> How long a claim stays open before the payout, giving you time to stop it.</li>
        </ul>
        <p>Both periods must be at least 60 seconds. <strong>Use demo preset</strong> sets 2 minutes of waiting and 1 minute of review for testing. Keep <strong>Link a Unichain Sepolia vault</strong> on to get a second vault with the same split.</p>
      </section>
      <section>
        <h2>3. Review and fund</h2>
        <p>One Base transaction creates the plan, funds the Base vault, sets aside a fee reserve for Reactive’s callbacks and fixes the address of your Unichain vault. A wallet can have one active plan at a time.</p>
        <Note>After you sign, the plan page shows the Unichain vault as <em>Pending</em> for a few seconds, until Reactive creates it. You can send funds to that address right away; anything sent early is kept.</Note>
      </section>
      <section>
        <h2>After setup</h2>
        <p>Share each heir’s link from the plan page, or let heirs find the plan under <Link to="/for-me">Plans for me</Link>. Then live normally: <Link to="/docs/proof-of-life">ordinary activity keeps the plan waiting</Link>.</p>
      </section>
    </>
  );
}

export function ProofOfLifePage() {
  return (
    <>
      <Head title="Proof of life" lead="Pusaka asks for no regular check-ins. Activity you already do keeps the plan waiting, on either chain." />
      <section>
        <h2>What counts</h2>
        <ul className="dx-checks">
          <Yes>An outgoing WETH or USDC transfer from your wallet on Base Sepolia or Unichain Sepolia. Swaps and spending through an approval count too.</Yes>
          <Yes>A deposit into either vault, or adding to its fee reserve.</Yes>
          <Yes>The <strong>Check in</strong> button on the plan page, on either chain.</Yes>
        </ul>
        <h2>What does not count</h2>
        <ul className="dx-checks">
          <No>Incoming transfers. Anyone can send you tokens.</No>
          <No>Plain ETH sent to another address. It emits no log, so use Check in instead.</No>
          <No>Tokens outside the allowlist, transfers into your own vaults, and the payout collecting your pledged tokens.</No>
        </ul>
      </section>
      <section>
        <h2>How it reaches Base</h2>
        <div className="dx-flow" aria-label="Unichain activity, Reactive Lasna, Base plan">
          <span><ChainBadge chain="unichain" size="sm" /> Your activity</span><i />
          <span><ChainBadge chain="lasna" size="sm" /> Reactive relays it</span><i />
          <span><ChainBadge chain="base" size="sm" /> Waiting time restarts</span>
        </div>
        <p>Reactive watches the allowlisted tokens and your vaults on both chains. When it sees your activity, it calls <code>heartbeat()</code> on the Base plan, which restarts the waiting time from the moment of the activity. Base checks the timestamp itself, so a late or repeated callback can never move the deadline backwards.</p>
        <p>To keep fees low, Reactive sends at most one heartbeat per twentieth of the waiting time, between one minute and one day. Later activity still postpones the next inactivity check. During an open claim, the first proof of life skips that spacing.</p>
        <Note>Each hop appears on the plan’s <Link to="/activity">Activity</Link> page with its transaction on every chain.</Note>
      </section>
    </>
  );
}

export function ClaimsPage() {
  return (
    <>
      <Head title="Claims and review" lead="A claim is the plan’s way of saying the owner may be gone. It never pays at once: a review period always comes first." />
      <section>
        <h2>Two ways a claim opens</h2>
        <ul className="dx-list">
          <li><strong>Inactivity.</strong> A scheduled Reactive tick finds the waiting time has passed and calls <code>triggerByInactivity()</code> on Base.</li>
          <li><strong>Trusted contacts.</strong> Two of the three contacts confirm on the plan page while it is active. The claim opens with the second confirmation.</li>
        </ul>
        <p>Reactive checks deadlines on a cron that slows down when nothing is due: about every 3 hours while the next deadline is more than 8 hours away, about every 18 minutes within 8 hours, and about every 2 minutes within the last 20 minutes.</p>
      </section>
      <section>
        <h2>The review period</h2>
        <p>While a claim is open, the owner can stop it with <strong>Stop claim</strong> (a check-in) or with any proof of life that reaches Base before the review ends. The plan then returns to active and the waiting time starts again.</p>
        <p>When the review ends, the next tick asks the plan to pay out. Once the review has ended, the claim can no longer be stopped.</p>
        <Note>If automation is ever late, anyone can press <strong>Open the claim</strong> after the deadline, or finalize the payout after the review. Both calls check the same timestamps as Reactive’s callbacks.</Note>
      </section>
      <section>
        <h2>Closing a plan</h2>
        <p>While the plan is active, the owner can close it and withdraw the funds. Closing also releases the Unichain vault for withdrawals there.</p>
      </section>
    </>
  );
}

export function PayoutsPage() {
  return (
    <>
      <Head title="Payouts" lead="When the review ends, both chains pay the same heirs in the same shares, a few seconds apart." />
      <section>
        <h2>Order of events</h2>
        <ol className="dx-steps">
          <li><strong>Base pays first.</strong> A Reactive tick calls <code>finalize()</code>. The Base vault pays every heir and emits <code>Distributed</code>.</li>
          <li><strong>Unichain follows.</strong> Reactive sees <code>Distributed</code> and calls <code>payout()</code> on the Unichain vault, which pays the same shares.</li>
        </ol>
        <p>Each vault pays the ETH it holds, tokens deposited into it and tokens pledged from the owner’s wallet. The bequest is taken first, then the heirs split the rest.</p>
      </section>
      <section>
        <h2>What heirs need to do</h2>
        <p>Nothing. Payments arrive at the addresses in the plan. Heirs need no gas, no wallet connection and no claim transaction.</p>
        <p>To follow a plan, an heir can open the link the owner shared, or connect a wallet and open <Link to="/for-me">Plans for me</Link>. The heir page shows the expected or received amount on each chain.</p>
        <Note>If a transfer to an heir fails, for example because the address is a contract that rejects ETH, the vault records the amount as deferred and the heir can withdraw it later. One failing heir never blocks the others.</Note>
      </section>
    </>
  );
}

export function TokensFeesPage() {
  return (
    <>
      <Head title="Tokens and fees" lead="Native ETH has to sit in a vault. WETH and USDC can stay in your wallet until a payout actually runs." />
      <section>
        <h2>Deposit or pledge</h2>
        <ul className="dx-list">
          <li><strong>Deposit</strong> ETH into a vault from the plan page. Deposits also count as proof of life.</li>
          <li><strong>Pledge</strong> WETH or USDC instead of moving it: the app asks you to approve the vault. At payout the vault collects the smaller of the approval and your balance, and splits it with the rest of the estate.</li>
        </ul>
        <p>Pledged tokens stay yours. You can spend them, and you can revoke the approval at any time. A revoked or failing pledge is skipped and never blocks the payout.</p>
        <p>The allowlisted tokens are WETH (<code>0x4200…0006</code>) and Circle’s test USDC, on each chain.</p>
      </section>
      <section>
        <h2>Callback fees</h2>
        <p>Reactive’s callbacks into a vault are paid from that vault’s fee reserve at the chain’s callback proxy. Registration sets aside a reserve for the Base vault. Use <strong>Fund fees</strong> on the plan page to top up either vault; the Unichain reserve can be funded before the vault exists.</p>
        <Note>If a reserve runs out, fees can draw on the vault’s own ETH. The plan page warns when a reserve is low, so keep both funded to protect the estate.</Note>
        <p>Reactive’s own work on Lasna is paid in lREACT by the Pusaka contract. It stays cheap while idle by using the slowest cron that still meets the next deadline, and stops ticking when no plans are left to watch.</p>
      </section>
    </>
  );
}

export function SafetyPage() {
  return (
    <>
      <Head title="Safety and fallbacks" lead="Reactive nudges and the plan decides. Every rule that matters is checked on-chain by the plan itself." />
      <section>
        <h2>Safety by design</h2>
        <ul className="dx-list">
          <li><strong>No early or double payout.</strong> Every callback is checked against the plan’s own timestamps and revision, so a late, early or repeated callback changes nothing.</li>
          <li><strong>One split on two chains.</strong> The Unichain vault’s address commits to the plan and its split. Only a vault with the split committed on Base can live there, and each cross-chain callback checks it again.</li>
          <li><strong>Proof of life can’t be faked.</strong> Only allowlisted tokens and the plan’s own vaults are watched, and only outgoing activity from the owner counts.</li>
          <li><strong>Plans come from one registry.</strong> Reactive only follows plans registered through <code>PusakaRegistry</code>.</li>
        </ul>
      </section>
      <section>
        <h2>If something goes wrong</h2>
        <ul className="dx-list">
          <li><strong>Automation stops.</strong> Anyone can open an overdue claim (<code>triggerPublic</code>), pay out after review (<code>finalizePublic</code>), or retry the Unichain payout on Lasna (<code>retrySatellite</code>).</li>
          <li><strong>The vault callback never arrives.</strong> The owner can create the Unichain vault directly. It lands at the same address, and a late callback then does nothing.</li>
          <li><strong>A transfer fails.</strong> The amount is recorded as deferred and the heir withdraws it later.</li>
        </ul>
      </section>
      <section>
        <h2>Limits</h2>
        <ul className="dx-list">
          <li>At least 60 seconds each for the waiting time and the review period.</li>
          <li>Up to 12 heirs, a bequest of at most one third, and at least 0.01% of the estate per heir.</li>
          <li>These are testnet contracts. Use test funds only.</li>
        </ul>
      </section>
    </>
  );
}

const CONTRACTS: { name: string; chain: Network; address?: Address; note: string }[] = [
  { name: 'PusakaRegistry', chain: 'base', address: '0x0BCC409C825232318e24e9cA5203E3D64BD10832', note: 'Registers plans and asks for the Unichain vault' },
  { name: 'PlanDeployer', chain: 'base', address: '0xe56DF942bb24D2E257207F5fcE5D61FE1f3DB9d4', note: 'Deploys each plan for the registry' },
  { name: 'PusakaPlan', chain: 'base', address: recordedPlan, note: 'One per plan; this is the recorded one' },
  { name: 'SatelliteFactory', chain: 'unichain', address: '0xd0727F792300c8Bd25a29fd00A181297CEcE94E5', note: 'Creates Unichain vaults for Reactive' },
  { name: 'SatelliteVault', chain: 'unichain', address: '0xCCBF89B88eFd5975D809408Cc4C7b62BbD1d109D', note: 'One per linked plan; this is the recorded one' },
  { name: 'PusakaReactive', chain: 'lasna', address: '0xE6d902B18B6F2De6063b54af308F0B4b6AD53538', note: 'Watches both chains and sends every callback' },
];

const LOOP_TITLES = { vault: 'Vault on Unichain', heartbeat: 'Proof of life', claim: 'Claim opens', payout: 'Home payout', satellite: 'Cross-chain payout' } as const;

export function ContractsPage() {
  return (
    <>
      <Head title="Contracts and evidence" lead="Every contract is verified on Sourcify, and every loop has a recorded run you can open in the explorers." />
      <section>
        <h2>Deployed contracts</h2>
        <div className="dx-table-wrap">
          <table className="dx-table">
            <thead><tr><th>Contract</th><th>Network</th><th>Address</th></tr></thead>
            <tbody>
              {CONTRACTS.map(({ name, chain, address, note }) => (
                <tr key={name}>
                  <td><strong>{name}</strong><span className="dx-cell-note">{note}</span></td>
                  <td><span className="dx-chain"><ChainBadge chain={chain} size="sm" /> {networks[chain].label}</span></td>
                  <td>{address && <Ext href={addressUrl(chain, address)}><code>{address.slice(0, 8)}…{address.slice(-6)}</code></Ext>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>Callback proxies: Base Sepolia <code>{callbackProxies.base}</code>, Unichain Sepolia <code>{callbackProxies.unichain}</code>.</p>
      </section>
      <section>
        <h2>The recorded run</h2>
        <p>A faraid split between a wife, a son, a daughter and a mother, with a 10% bequest, a 180-second waiting time and a 120-second review. ETH and pledged USDC were paid on both chains. <Link to={planPath(recordedPlan)}>Open the recorded plan</Link>.</p>
        <div className="dx-table-wrap">
          <table className="dx-table">
            <thead><tr><th>Loop</th><th>Origin</th><th>Reactive</th><th>Callback</th></tr></thead>
            <tbody>
              {Object.values(recordedLoops).map((trace) => (
                <tr key={trace.id}>
                  <td><strong>{LOOP_TITLES[trace.kind]}</strong></td>
                  {[trace.origin, trace.reactive, trace.callback].map((hop, index) => (
                    <td key={index}>{hop && <Ext href={transactionUrl(hop.chain, hop.hash)}><span className="dx-chain"><ChainBadge chain={hop.chain} size="sm" /> {networks[hop.chain].label}</span></Ext>}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section>
        <h2>Source</h2>
        <p>Contracts, tests and this app are in the <Ext href={REPO_URL}>public repository</Ext>. The README covers building, testing and deploying your own copy.</p>
      </section>
    </>
  );
}
