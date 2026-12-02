import { Activity, Clock3, GitBranch, Send } from 'lucide-react';
import { Link } from 'react-router-dom';
import { loops, proofOfLifeNote } from '../../lib/pusaka/loops';
import { SplitWords } from './motion';
import { useInView } from './useInView';

const ICONS = { heartbeat: Activity, claim: Clock3, payout: Send, satellite: GitBranch };
const TITLE = 'Four loops keep the plan running.';

export function ReactiveLoops() {
  const [ref, seen] = useInView<HTMLElement>(0.08);
  return (
    <section ref={ref} className="lp-section home-loops" aria-labelledby="home-loops-title">
      <header className="lp-head">
        <h2 id="home-loops-title" className="lp-h2" aria-label={TITLE}><SplitWords text={TITLE} seen={seen} /></h2>
        <p className="lp-sub">Reactive handles every step. No keeper, relayer or company has to be there when your family needs the plan.</p>
      </header>
      <ul className="home-loops__grid">
        {loops.map(({ kind, title, description }) => {
          const Icon = ICONS[kind];
          return (
            <li key={kind} className="home-loops__card">
              <Icon size={20} aria-hidden />
              <h3>{title}</h3>
              <p>{description}</p>
            </li>
          );
        })}
      </ul>
      <p className="home-loops__note">{proofOfLifeNote} <Link to="/demo">Follow the loops in the demo</Link>.</p>
    </section>
  );
}
