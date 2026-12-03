import { Activity, ArrowRight, Boxes, Clock3, GitBranch, Hand, HandCoins, LifeBuoy, PauseCircle, Send, UserCheck, Users } from 'lucide-react';
import { ButtonLink } from '../../components/Button';
import { ChainBadge } from '../../components/ChainMark';
import { loops } from '../../lib/pusaka/loops';
import { recordedLoops } from '../../lib/pusaka/recordedDemo';
import { ShareFlower } from '../home/ShareFlower';
import { LoopSequence } from '../plan/LoopTimeline';

const ICONS = { vault: Boxes, heartbeat: Activity, claim: Clock3, payout: Send, satellite: GitBranch };

const NOTES: Partial<Record<keyof typeof ICONS, string>> = {
  claim: 'During review the owner can still check in, or send a watched token, to cancel the claim.',
  satellite: 'Heirs need no gas, wallet connection or claim transaction. A failed transfer is recorded and the heir can withdraw it later.',
};

const SAFEGUARDS = [
  { icon: PauseCircle, title: 'The owner has the last word', text: 'A check-in or a watched transfer during review cancels the claim. Trusted contacts can only start a review, never move funds.' },
  { icon: HandCoins, title: 'Heirs do nothing', text: 'Payouts arrive at the addresses you chose, on every chain you funded, in the same shares.' },
  { icon: LifeBuoy, title: 'No plan gets stuck', text: 'If Reactive ever stops, anyone can open an overdue claim, pay out after review or retry the Unichain payout.' },
  { icon: Hand, title: 'Settled plans cost nothing', text: 'After the payout, the Reactive contract stops its scheduled checks for that plan.' },
];

export function OverviewPage() {
  return (
    <>
      <header className="dx-head">
        <h1>How Pusaka works</h1>
        <p className="dx-lead">
          You set the plan up once. Reactive then watches your wallet on Base and Unichain and runs every later step
          on its own. If you stay quiet for the whole waiting time, a claim opens, and after a review period your heirs
          are paid on both chains.
        </p>
        <div className="pn-actions">
          <ButtonLink to="/demo" icon={<ArrowRight />}>Watch the live demo</ButtonLink>
          <ButtonLink to="/docs/create-a-plan" variant="secondary">Create a plan, step by step</ButtonLink>
        </div>
      </header>

      <section aria-labelledby="hw-setup">
        <h2 id="hw-setup">Set it up once</h2>
        <ol className="hw-setup">
          <li className="hw-card">
            <span className="hw-step num">1</span>
            <div className="hw-visual" aria-hidden>
              <ShareFlower heirs={[{ name: 'A', share: 50 }, { name: 'B', share: 30 }, { name: 'C', share: 20 }]} size={72} />
            </div>
            <h3><Users aria-hidden /> Choose heirs and shares</h3>
            <p>Split equally, set your own shares, or use the Islamic faraid template. A bequest to anyone, up to one third, is paid first.</p>
          </li>
          <li className="hw-card">
            <span className="hw-step num">2</span>
            <div className="hw-visual hw-contacts" aria-hidden>
              <span data-on="true"><UserCheck /></span><span data-on="true"><UserCheck /></span><span><UserCheck /></span>
            </div>
            <h3><UserCheck aria-hidden /> Name three trusted contacts</h3>
            <p>Two of the three can open a claim before your waiting time ends, for example after a known death.</p>
          </li>
          <li className="hw-card">
            <span className="hw-step num">3</span>
            <div className="hw-visual hw-chains" aria-hidden>
              <ChainBadge chain="base" /><i /><ChainBadge chain="lasna" /><i /><ChainBadge chain="unichain" />
            </div>
            <h3><Clock3 aria-hidden /> Set the clock and sign once</h3>
            <p>Pick a waiting time and a review period and fund the plan on Base. The same transaction asks Reactive to build your Unichain vault.</p>
          </li>
        </ol>
      </section>

      <section aria-labelledby="hw-loops">
        <h2 id="hw-loops">Five loops run it for you</h2>
        <p>Each loop starts with an event on one chain, runs on Reactive Lasna and ends with a callback. The hops below are real transactions from the recorded testnet run.</p>
        <ol className="hw-loops">
          {loops.map(({ kind, title, description }, index) => {
            const Icon = ICONS[kind];
            return (
              <li key={kind} className="hw-card hw-loop">
                <div className="hw-loop-text">
                  <span className="hw-icon" aria-hidden><Icon /></span>
                  <div>
                    <p className="hw-loop-n num">Loop {index + 1}</p>
                    <h3>{title}</h3>
                    <p>{description}</p>
                    {NOTES[kind] && <p className="hw-note">{NOTES[kind]}</p>}
                  </div>
                </div>
                <div className="hw-loop-proof"><LoopSequence trace={recordedLoops[kind]} showTitle={false} /></div>
              </li>
            );
          })}
        </ol>
      </section>

      <section aria-labelledby="hw-safe">
        <h2 id="hw-safe">Built so nobody gets stuck</h2>
        <ul className="hw-safe">
          {SAFEGUARDS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="hw-card">
              <span className="hw-icon" aria-hidden><Icon /></span>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
