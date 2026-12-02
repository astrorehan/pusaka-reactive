import { ArrowRight } from 'lucide-react';
import { networks } from '../../lib/pusaka/chains';
import { loops } from '../../lib/pusaka/loops';
import type { Hop, LoopTrace, Plan } from '../../lib/pusaka/types';
import { TxLink } from './bits';
import { useTimeline } from './usePlan';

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

export function LoopSequence({ trace, demo = false, showTitle = true }: { trace: LoopTrace; demo?: boolean; showTitle?: boolean }) {
  const loop = loops.find(({ kind }) => kind === trace.kind)!;
  const hops = [trace.origin, trace.reactive, trace.callback];
  const total = elapsed(trace.origin, trace.callback);
  return (
    <>
      {showTitle && <div className="pn-loop-head">
        <h3>{loop.title}</h3>
        {total !== null && total >= 0 && <span className="pn-loop-total num">{total} s between first and last block</span>}
      </div>}
      <ol className="pn-loop-hops" aria-label={loop.title}>
        {hops.map((hop, index) => (
          <li key={STAGES[index]} className="pn-loop-hop">
            {index > 0 && <Duration seconds={elapsed(hops[index - 1], hop)} />}
            <div className="pn-hop">
              <span className="pn-hop__stage">{STAGES[index]}</span>
              <strong>{loop.stages[index]}</strong>
              {hop?.hash ? <TxLink network={hop.chain} hash={hop.hash}>{networks[hop.chain].label}</TxLink>
                : <span className="muted">{demo ? hop ? networks[hop.chain].label : 'Pending' : 'Awaiting transaction evidence'}</span>}
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

export function PlanTimeline({ plan, simulatedTraces }: { plan: Plan; simulatedTraces?: LoopTrace[] }) {
  const timeline = useTimeline(plan);
  return <LoopTimeline traces={simulatedTraces ?? timeline.data?.traces ?? []} demo={plan.demo}
    loading={!plan.demo && timeline.isPending} incomplete={!!timeline.data?.incomplete || timeline.isError} retry={() => { void timeline.refetch(); }} />;
}

function LoopTimeline({ traces, demo, loading, incomplete, retry }: {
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
      {demo ? <p className="pn-note">The events and times shown here are simulated.</p>
        : <p className="pn-note">Times compare the recorded block timestamps. Network clocks can differ.</p>}
      {incomplete && <p className="pn-note" role="status">Some transaction history is temporarily unavailable.</p>}
      {loading && <p className="pn-note" role="status">Loading transaction history…</p>}
      {!loading && !traces.length && <p className="pn-note">The timeline fills as Reactive completes each step.</p>}
      {traces.length > 0 && (
        <ol className="pn-loop-list">
          {traces.map((trace) => <li key={trace.id} className="pn-loop"><LoopSequence trace={trace} demo={demo} /></li>)}
        </ol>
      )}
    </section>
  );
}
