import { useState } from 'react';
import { ArrowDownLeft, Clock3, Fingerprint, ShieldCheck, SquareStack } from 'lucide-react';
import { SplitWords } from './motion';
import { useInView } from './useInView';
import './cheat.css';

const scenarios = [
  {
    title: 'Fake activity', icon: Fingerprint,
    attempt: 'An unrecognized token reports activity from the owner’s address.',
    guard: 'Reactive listens only to the watched token contracts recorded at registration. Events from other contracts leave the timer unchanged.',
  },
  {
    title: 'Incoming transfer', icon: ArrowDownLeft,
    attempt: 'Someone sends a watched token to the owner to keep a plan active.',
    guard: 'Reactive checks the sender. Only a positive outgoing transfer of a watched token counts, including spending the owner previously authorized.',
  },
  {
    title: 'Early or repeat payout', icon: Clock3,
    attempt: 'A payout callback arrives before the review ends or after the plan has paid.',
    guard: 'The Base plan checks its own review deadline, state and revision. It pays once, after review. The linked vault also checks the plan ID and the recorded split.',
  },
  {
    title: 'Unregistered plan', icon: SquareStack,
    attempt: 'A different contract announces itself as a Pusaka plan.',
    guard: 'Reactive accepts new plans through the Pusaka registry on Base Sepolia. Only registered plans enter its schedule.',
  },
] as const;

const title = 'What if someone tries to cheat?';

export function CheatSection() {
  const [ref, seen] = useInView<HTMLElement>(0.08);
  const [active, setActive] = useState(0);
  const scenario = scenarios[active];
  const Icon = scenario.icon;
  return (
    <section ref={ref} className="lp-section safety" aria-labelledby="plan-safety">
      <header className="lp-head">
        <h2 id="plan-safety" className="lp-h2" aria-label={title}><SplitWords text={title} seen={seen} /></h2>
      </header>
      <div className="safety__card">
        <div className="safety__choices" aria-label="Choose a scenario">
          {scenarios.map(({ title, icon: Item }, index) => (
            <button key={title} type="button" aria-pressed={active === index} aria-controls="safety-outcome" onClick={() => setActive(index)}>
              <Item size={18} aria-hidden /> {title}
            </button>
          ))}
        </div>
        <div id="safety-outcome" className="safety__result" aria-live="polite">
          <div className="safety__entry">
            <span className="safety__icon"><Icon size={20} aria-hidden /></span>
            <div><h3>What someone tries</h3><p>{scenario.attempt}</p></div>
          </div>
          <div className="safety__entry">
            <span className="safety__icon"><ShieldCheck size={21} aria-hidden /></span>
            <div><h3>What the contracts enforce</h3><p>{scenario.guard}</p></div>
          </div>
        </div>
      </div>
    </section>
  );
}
