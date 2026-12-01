import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { shortAddress } from '../../lib/format';
import { networks, transactionUrl } from '../../lib/pusaka/chains';
import { loops } from '../../lib/pusaka/loops';
import type { Hop, LoopTrace } from '../../lib/pusaka/types';

const STAGES = ['Origin', 'Reactive', 'Callback'] as const;

function elapsed(from?: Hop, to?: Hop) {
  if (from?.timestamp == null || to?.timestamp == null) return null;
  return to.timestamp - from.timestamp;
}

function Duration({ seconds }: { seconds: number | null }) {
  return (
    <span className="pn-loop-delay" aria-label={seconds === null ? 'Time unavailable' : seconds < 0 ? 'The chain clocks differ' : `${seconds} seconds elapsed`}>
      <ArrowRight size={14} aria-hidden />
      {seconds !== null && <span className="num">{seconds >= 0 ? `+${seconds}s` : 'Clock skew'}</span>}
    </span>
  );
}

export function LoopTimeline({ traces, demo, loading, incomplete, retry }: {
  traces: LoopTrace[];
  demo: boolean;
  loading: boolean;
  incomplete: boolean;
  retry?: () => void;
}) {
  return (
    <section className="pn-card pn-timeline" aria-labelledby="loop-title">
      <div className="pn-card-head">
        <h2 id="loop-title">Reactive loop timeline</h2>
        {incomplete && retry && <button type="button" className="pn-text-button" onClick={retry}>Refresh</button>}
      </div>
      <p className="pn-note">Origin transaction → Reactive transaction → callback.</p>
      {demo ? <p className="pn-note">Demo timings are simulated. Open the network links to explore each chain.</p>
        : <p className="pn-note">Times come from transaction block timestamps. Linked evidence fills in the origin and Reactive transactions where available.</p>}
      {incomplete && <p className="pn-note" role="status">Some transaction history is temporarily unavailable.</p>}
      {loading && <p className="pn-note" role="status">Loading transaction history…</p>}
      {!loading && !traces.length && <p className="pn-note">The timeline fills as Reactive completes each step.</p>}
      {traces.length > 0 && (
        <ol className="pn-loop-list">
          {traces.map((trace) => {
            const loop = loops.find(({ kind }) => kind === trace.kind)!;
            const hops = [trace.origin, trace.reactive, trace.callback];
            const total = elapsed(trace.origin, trace.callback);
            return (
              <li key={trace.id} className="pn-loop">
                <div className="pn-loop-head">
                  <h3>{loop.title}</h3>
                  {total !== null && total >= 0 && <span className="pn-loop-total num">{total} s total</span>}
                </div>
                <ol className="pn-loop-hops">
                  {hops.map((hop, index) => (
                    <li key={STAGES[index]} className="pn-loop-hop">
                      {index > 0 && <Duration seconds={elapsed(hops[index - 1], hop)} />}
                      <div className="pn-hop">
                        <span className="pn-hop__stage">{STAGES[index]}</span>
                        <strong>{loop.stages[index]}</strong>
                        {hop ? (
                          <a className="pn-external" href={hop.hash ? transactionUrl(hop.chain, hop.hash) : networks[hop.chain].explorer}
                            target="_blank" rel="noreferrer">
                            {hop.hash ? shortAddress(hop.hash) : networks[hop.chain].label}<ArrowUpRight size={14} aria-hidden />
                            {hop.hash && <span className="sr-only"> on {networks[hop.chain].label}</span>}
                          </a>
                        ) : <span className="muted">{demo ? 'Pending' : 'Awaiting transaction evidence'}</span>}
                      </div>
                    </li>
                  ))}
                </ol>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
