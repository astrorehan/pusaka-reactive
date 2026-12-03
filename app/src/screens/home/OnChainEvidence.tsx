// "Recorded on three testnets.": the demo plan's real transactions, loop by loop, each linking to its explorer.
// Everything comes from recordedDemo.ts, which is regenerated after each deployment; nothing is hard-coded here.
import { ArrowUpRight } from 'lucide-react';
import type { Hash } from 'viem';
import { addressUrl, networks, transactionUrl } from '../../lib/pusaka/chains';
import { loops } from '../../lib/pusaka/loops';
import { recordedLoops, recordedPlan } from '../../lib/pusaka/recordedDemo';
import { shortAddress } from '../../lib/format';
import { SplitWords } from './motion';
import { useInView } from './useInView';
import './capabilities.css';

type Network = keyof typeof networks;
interface Hop { chain: Network; hash: Hash; timestamp: number }
interface Trace { id: string; kind: string; origin?: Hop; reactive?: Hop; callback?: Hop }

const TITLE = 'Recorded on three testnets.';
const STEPS = [
  { key: 'origin', label: 'Trigger' },
  { key: 'reactive', label: 'Reactive' },
  { key: 'callback', label: 'Callback' },
] as const;

const titleOf = (kind: string) => loops.find((l) => l.kind === kind)?.title ?? kind;

export function OnChainEvidence() {
  const [ref, seen] = useInView<HTMLElement>(0.08);
  const traces = Object.values(recordedLoops) as Trace[];
  return (
    <section ref={ref} className="lp-section ev" aria-labelledby="ev-title">
      <header className="lp-head">
        <h2 id="ev-title" className="lp-h2" aria-label={TITLE}><SplitWords text={TITLE} seen={seen} /></h2>
        <p className={`lp-sub fade-up${seen ? ' is-seen' : ''}`} style={{ animationDelay: '300ms' }}>
          The demo plan ran its full life on Base Sepolia, Reactive Lasna and Unichain Sepolia. Each link opens the event
          that started a loop, the Reactive transaction on Lasna, or the callback it delivered.
        </p>
        <a className={`ev-plan fade-up${seen ? ' is-seen' : ''}`} style={{ animationDelay: '360ms' }} href={addressUrl('base', recordedPlan)} target="_blank" rel="noreferrer">
          Demo plan <span className="mono">{shortAddress(recordedPlan)}</span> on {networks.base.label} <ArrowUpRight aria-hidden />
        </a>
      </header>
      <ol className={`ev-grid fade-up${seen ? ' is-seen' : ''}`} style={{ animationDelay: '420ms' }}>
        {traces.map((trace) => {
          const span = trace.origin && trace.callback ? trace.callback.timestamp - trace.origin.timestamp : null;
          return (
            <li key={trace.id} className="ev-card">
              <h3>{titleOf(trace.kind)}</h3>
              <ul className="ev-hops">
                {STEPS.map(({ key, label }) => {
                  const hop = trace[key];
                  if (!hop) return null;
                  return (
                    <li key={key}>
                      <a href={transactionUrl(hop.chain, hop.hash)} target="_blank" rel="noreferrer" className="ev-hop" data-chain={hop.chain}>
                        <span className="ev-hop__role">{label}</span>
                        <span className="ev-hop__chain">{networks[hop.chain].label}</span>
                        <span className="ev-hop__hash mono">{shortAddress(hop.hash, 8, 6)}</span>
                        <ArrowUpRight className="ev-hop__go" aria-hidden />
                      </a>
                    </li>
                  );
                })}
              </ul>
              {span !== null && span >= 0 && (
                <p className="ev-card__time"><span className="num">{span}</span> s from trigger to callback, by block timestamps</p>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
