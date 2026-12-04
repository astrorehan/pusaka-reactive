// "Latest from Reactive": the newest loop of this plan, drawn as three chain medallions on one rail with the
// seconds between them. It sits in the countdown card, so the moment Reactive answers (a vault built on Unichain,
// a transfer on another chain restarting the wait, a claim opening) shows where the eye already is. A new loop
// remounts the strip, so it plays in; a hop still in flight pulses.
import { ArrowRight, Clock3 } from 'lucide-react';
import { ChainGlyph } from '../../components/ChainMark';
import { networks } from '../../lib/pusaka/chains';
import { loops } from '../../lib/pusaka/loops';
import type { Hop, LoopKind, LoopTrace, Network } from '../../lib/pusaka/types';
import { TxLink } from './bits';
import { formatClock } from './time';
import './reactive-pulse.css';

const ROUTE: Record<LoopKind, [Network, Network, Network]> = {
  vault: ['base', 'lasna', 'unichain'],
  heartbeat: ['unichain', 'lasna', 'base'],
  claim: ['lasna', 'lasna', 'base'],
  payout: ['lasna', 'lasna', 'base'],
  satellite: ['base', 'lasna', 'unichain'],
};

function gap(from?: Hop, to?: Hop) {
  if (from?.timestamp == null || to?.timestamp == null) return null;
  const seconds = to.timestamp - from.timestamp;
  // Testnet block clocks can disagree by a second or two; a negative gap means nothing to a reader.
  return seconds >= 0 ? seconds : null;
}

/** One plain sentence for the strip, with the measured time when both ends are known. */
function sentence(trace: LoopTrace, total: number | null, owner: boolean) {
  const origin = networks[trace.origin?.chain ?? ROUTE[trace.kind][0]].label;
  const later = total === null ? '' : ` ${total} s later`;
  const done = !!trace.callback;
  const whose = owner ? 'your' : 'the owner’s';
  switch (trace.kind) {
    case 'vault':
      if (done && !trace.reactive) return 'The Unichain Sepolia vault exists at the address the Base registration fixed.';
      return done ? `Reactive built ${owner ? 'your' : 'the plan’s'} vault on Unichain Sepolia${total === null ? '' : ` ${total} s after the one Base transaction`}.`
        : 'Reactive is building the Unichain Sepolia vault from the Base registration.';
    case 'heartbeat':
      return done ? `${owner ? 'Your' : 'The owner’s'} wallet activity on ${origin} restarted the waiting time on Base Sepolia${later}.`
        : `Reactive saw ${whose} wallet activity on ${origin} and is restarting the waiting time on Base Sepolia.`;
    case 'claim':
      return done ? `The waiting time ran out in silence, so Reactive opened the claim on Base Sepolia${later}.`
        : 'The waiting time ran out. Reactive is opening the claim on Base Sepolia.';
    case 'payout':
      return done ? `The review ended without a check-in, so Reactive paid the heirs on Base Sepolia${later}.`
        : 'The review ended. Reactive is paying the heirs on Base Sepolia.';
    case 'satellite':
      return done ? `Unichain Sepolia paid the same shares${later}, after Base Sepolia paid out.`
        : 'Base Sepolia paid out. Reactive is paying the same shares on Unichain Sepolia.';
  }
}

export function ReactivePulse({ trace, demo, owner }: { trace: LoopTrace; demo: boolean; owner: boolean }) {
  const loop = loops.find(({ kind }) => kind === trace.kind)!;
  const hops = [trace.origin, trace.reactive, trace.callback] as const;
  const total = gap(trace.origin, trace.callback);
  const inFlight = !trace.callback;
  // The first hop still waiting is the one Reactive is working on.
  const working = hops.findIndex((hop) => !hop);

  return (
    <section className="rp" data-state={inFlight ? 'flight' : 'done'} aria-label="Latest from Reactive" aria-live="polite">
      <div className="rp__head">
        <span className="rp__eyebrow">Latest from Reactive</span>
        <strong className="rp__title">{loop.title}</strong>
        {total !== null && (
          <span className="rp__total num"><Clock3 size={12} aria-hidden />{total} s across chains</span>
        )}
        {inFlight && <span className="rp__total rp__total--flight">In flight</span>}
      </div>
      <ol className="rp__rail">
        {hops.map((hop, index) => {
          const chain = hop?.chain ?? ROUTE[trace.kind][index];
          const seconds = index > 0 ? gap(hops[index - 1], hop) : null;
          return (
            <li key={index} className="rp__hop" data-chain={chain} data-pending={!hop || undefined} data-working={index === working || undefined}>
              {index > 0 && (
                <span className="rp__gap" aria-hidden>
                  <ArrowRight size={11} />
                  {seconds !== null && <span className="num">+{seconds}s</span>}
                </span>
              )}
              <span className="rp__medallion" data-chain={chain} aria-hidden>
                <ChainGlyph chain={chain} size={18} boltFill="#fff8ec" />
              </span>
              <span className="rp__stage">{loop.stages[index]}</span>
              <span className="rp__meta">
                {hop?.hash && !demo
                  ? <TxLink network={hop.chain} hash={hop.hash}>{networks[hop.chain].label}</TxLink>
                  : <span>{networks[chain].label}</span>}
                {hop?.timestamp != null && <span className="mono num">{formatClock(hop.timestamp * 1000)}</span>}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="rp__line">{sentence(trace, total, owner)}</p>
    </section>
  );
}
