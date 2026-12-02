import { useEffect, useState } from 'react';
import { Activity, ArrowRight, Check, Clock3, GitBranch, RotateCcw } from 'lucide-react';
import { Button, ButtonLink } from '../../components/Button';
import { formatEth, sharePercent } from '../../lib/format';
import { demoDefault } from '../../lib/pusaka/chains';
import { readGuidedDemo } from '../../lib/pusaka/demo';
import { unixNow } from '../../lib/pusaka/math';
import { planPath } from '../../lib/pusaka/paths';
import { recordedLoops, recordedPlan } from '../../lib/pusaka/recordedDemo';
import { ShareFlower } from '../home/ShareFlower';
import { LoopSequence } from '../plan/LoopTimeline';
import { statusLabel } from '../plan/planLabels';
import '../plan/plan.css';
import './demo.css';

const steps = [
  { title: 'Proof of life', icon: Activity, story: 'The owner sends a watched token. Reactive sees it and restarts the waiting period on Base.', action: 'Simulate a token transfer' },
  { title: 'Claim and review', icon: Clock3, story: 'The owner goes quiet. A scheduled Reactive tick opens a claim and starts the review period. The owner can still check in.', action: 'Advance to the claim' },
  { title: 'Automatic payout', icon: GitBranch, story: 'The review ends. Reactive pays the heirs on Base, then uses that payout event to pay the same shares on Unichain.', action: 'Advance through review' },
] as const;

const replayStatus = [
  '', 'Waiting period restarted on Base Sepolia.', 'Claim opened on Base Sepolia.', 'Both vaults allocated the heirs’ shares.',
];

export function DemoStory() {
  const [stage, setStage] = useState(0);
  const [start, setStart] = useState(unixNow);
  const { plan } = readGuidedDemo(start, stage);
  const step = steps[stage];
  const proofs = stage === 1 ? [recordedLoops.heartbeat] : stage === 2 ? [recordedLoops.claim] : Object.values(recordedLoops);
  const total = plan.heirs.reduce((sum, heir) => sum + heir.share, 0n);
  useEffect(() => { document.title = 'One-minute demo · Pusaka'; }, []);

  function restart() {
    setStage(0);
    setStart(unixNow());
  }

  return (
    <div className="ds enter">
      <header className="ds-intro">
        <h1>See Pusaka in one minute.</h1>
        <p>Follow a plan from one token transfer to payouts on two chains. Use the replay without a wallet, then inspect the transactions from a real testnet run.</p>
      </header>
      <ol className="ds-steps" aria-label="Replay progress">
        {steps.map(({ title, icon: Icon }, index) => (
          <li key={title} data-state={stage > index ? 'done' : stage === index ? 'current' : 'upcoming'} aria-current={stage === index ? 'step' : undefined}>
            <span>{stage > index ? <Check size={18} aria-label="Complete" /> : <Icon size={18} aria-hidden />}</span><strong>{title}</strong>
          </li>
        ))}
      </ol>
      <div className="ds-grid">
        <section className="ds-scene" aria-labelledby="ds-stage">
          <p className="ds-stage-status" role="status">{replayStatus[stage]}</p>
          <h2 id="ds-stage">{step?.title ?? 'The heirs were paid.'}</h2>
          <p className="ds-story">{step?.story ?? 'The plan allocated the same shares from both vaults. Heirs receive their funds at the addresses the owner chose.'}</p>
          <div className="pn-actions">
            {step
              ? <Button type="button" size="lg" icon={<ArrowRight />} onClick={() => setStage((previous) => Math.min(previous + 1, steps.length))}>{step.action}</Button>
              : <ButtonLink to="/plan/demo" size="lg" icon={<ArrowRight />}>Explore an example plan</ButtonLink>}
            {stage > 0 && <Button type="button" variant="ghost" icon={<RotateCcw />} onClick={restart}>Restart replay</Button>}
          </div>
        </section>
        <section className="pn-card ds-plan" aria-labelledby="ds-plan">
          <div className="pn-card-head"><h2 id="ds-plan">Example plan</h2><span className="pn-status" data-status={plan.status}>{statusLabel(plan)}</span></div>
          <div className="ds-plan__heirs">
            <ShareFlower heirs={plan.heirs.map(({ name, share }) => ({ name: name ?? '', share: Number(share) }))} size={102} bloom />
            <ul>{plan.heirs.map((heir) => <li key={heir.address}><span>{heir.name}</span><strong className="num">{sharePercent(heir.share, total)}%</strong></li>)}</ul>
          </div>
          <dl className="ds-plan__vaults">
            {plan.vaults.map((vault) => (
              <div key={vault.chain}><dt>{vault.chain === 'base' ? 'Base' : 'Unichain'} {vault.state === 'paid' ? 'paid' : 'vault'}</dt>
                <dd className="num">{formatEth(vault.paid ?? vault.balance ?? 0n)}</dd></div>
            ))}
          </dl>
          <p className="pn-note">Simulated balances</p>
        </section>
      </div>
      <section className="pn-card ds-evidence" aria-labelledby="ds-evidence">
        <div className="pn-card-head">
          <h2 id="ds-evidence">Recorded testnet transactions</h2>
          {!demoDefault && <ButtonLink to={planPath(recordedPlan)} variant="secondary">Open recorded plan</ButtonLink>}
        </div>
        <p className="pn-note">{stage === 0 ? 'Start the replay to see the matching transactions from the recorded plan.' : 'Follow each origin, Lasna reaction and callback in its explorer. Times are from the chain blocks.'}</p>
        {stage > 0 && (
          <ol className="pn-loop-list">
            {proofs.map((trace) => <li className="pn-loop" key={trace.id}><LoopSequence trace={trace} /></li>)}
          </ol>
        )}
      </section>
      <div className="pn-actions ds-links">
        {stage < steps.length && <ButtonLink to="/plan/demo" variant="secondary">Explore the interactive plan</ButtonLink>}
        <ButtonLink to="/new" variant="ghost">Create a plan</ButtonLink>
      </div>
    </div>
  );
}
