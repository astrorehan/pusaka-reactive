import { useId, useState } from 'react';
import { ArrowRight, Check, Clock3 } from 'lucide-react';
import { ChainBadge, ChainGlyph } from '../../components/ChainMark';
import { networks } from '../../lib/pusaka/chains';
import { loops } from '../../lib/pusaka/loops';
import type { Hop, LoopKind, LoopTrace, Network, Plan } from '../../lib/pusaka/types';
import { TxLink } from './bits';
import { formatClock } from './time';
import { useTimeline } from './usePlan';
import './loop-explorer.css';

const STAGES = ['Origin', 'Reactive', 'Callback'] as const;

const LOOP_ORDER: Record<LoopKind, number> = {
  vault: 0,
  heartbeat: 1,
  claim: 2,
  payout: 3,
  satellite: 4,
};

function defaultHopChain(kind: LoopKind, stageIndex: number): Network {
  if (stageIndex === 1) return 'lasna';
  if (stageIndex === 2) return kind === 'satellite' || kind === 'vault' ? 'unichain' : 'base';
  if (kind === 'claim' || kind === 'payout') return 'lasna';
  return 'base';
}

function elapsed(from?: Hop, to?: Hop) {
  if (from?.timestamp == null || to?.timestamp == null) return null;
  return to.timestamp - from.timestamp;
}

function formatDelta(seconds: number | null) {
  if (seconds === null) return null;
  // Testnet block clocks can disagree by a few seconds; a negative gap is not meaningful to show.
  return seconds >= 0 ? `+${seconds}s` : null;
}

function eventNarrative(trace: LoopTrace, total: number | null): string {
  const originChain = networks[trace.origin?.chain ?? defaultHopChain(trace.kind, 0)].label;
  const originClock = trace.origin?.timestamp != null ? formatClock(trace.origin.timestamp * 1000) : null;
  const callbackClock = trace.callback?.timestamp != null ? formatClock(trace.callback.timestamp * 1000) : null;
  const span = total !== null && total >= 0 ? `${total} s later` : 'shortly after';

  if (trace.kind === 'vault') {
    if (!trace.callback) return 'The plan was registered on Base Sepolia. Reactive is creating its vault on Unichain Sepolia.';
    if (originClock && callbackClock) {
      return `At ${originClock}, the plan was registered on Base Sepolia; Reactive created its Unichain Sepolia vault with the same split ${span} (${callbackClock}).`;
    }
    return 'The plan was registered on Base Sepolia and Reactive created its Unichain Sepolia vault with the same split.';
  }
  if (trace.kind === 'heartbeat') {
    if (originClock && callbackClock) {
      return `At ${originClock}, wallet activity on ${originChain} restarted this plan’s waiting period on Base Sepolia ${span} (${callbackClock}).`;
    }
    return `Wallet activity on ${originChain} restarted this plan’s waiting period on Base Sepolia.`;
  }
  if (trace.kind === 'claim') {
    if (originClock && callbackClock) {
      return `At ${originClock}, the waiting period had elapsed and the claim opened on Base Sepolia ${span} (${callbackClock}).`;
    }
    return 'The waiting period elapsed and the claim opened on Base Sepolia.';
  }
  if (trace.kind === 'payout') {
    if (originClock && callbackClock) {
      return `At ${originClock}, the review period had closed with no check-in; Base Sepolia paid the heirs ${span} (${callbackClock}).`;
    }
    return 'The review period closed with no check-in and Base Sepolia paid out the estate.';
  }
  if (!trace.callback) {
    return `Base Sepolia paid out${originClock ? ` at ${originClock}` : ''}. Unichain Sepolia is waiting for its payout to confirm.`;
  }
  if (originClock && callbackClock) {
    return `Base Sepolia paid out at ${originClock}; Unichain Sepolia paid the same shares ${span} (${callbackClock}).`;
  }
  return 'After Base Sepolia paid out, Unichain Sepolia paid the same shares to the heirs.';
}

function Duration({ seconds }: { seconds: number | null }) {
  const known = seconds !== null && seconds >= 0;
  return (
    <span className="pn-loop-delay" aria-label={known ? `${seconds} seconds elapsed` : 'Time unavailable'}>
      <ArrowRight size={14} aria-hidden />
      {known && <span className="num">{formatDelta(seconds)}</span>}
    </span>
  );
}

/** Compact single-loop visual rail used on DemoStory and anywhere a standalone trace is displayed. */
export function LoopSequence({ trace, demo = false, showTitle = true }: { trace: LoopTrace; demo?: boolean; showTitle?: boolean }) {
  const loop = loops.find(({ kind }) => kind === trace.kind)!;
  const hops = [trace.origin, trace.reactive, trace.callback];
  const total = elapsed(trace.origin, trace.callback);
  return (
    <>
      {showTitle && (
        <div className="pn-loop-head">
          <h3>{loop.title}</h3>
          {total !== null && total >= 0 && <span className="pn-loop-total num">Done in {total} s, first to last block</span>}
        </div>
      )}
      <ol className="pn-loop-hops" aria-label={loop.title}>
        {hops.map((hop, index) => {
          const chain = hop?.chain ?? defaultHopChain(trace.kind, index);
          return (
            <li key={STAGES[index]} className="pn-loop-hop">
              {index > 0 && <Duration seconds={elapsed(hops[index - 1], hop)} />}
              <div className="pn-hop" data-chain={chain} data-pending={!hop ? 'true' : undefined}>
                <div className="pn-hop__top">
                  <ChainBadge chain={chain} size="sm" />
                  <span className="pn-hop__stage">{STAGES[index]}</span>
                </div>
                <strong>{loop.stages[index]}</strong>
                {hop?.hash ? (
                  <TxLink network={hop.chain} hash={hop.hash}>{networks[hop.chain].label}</TxLink>
                ) : (
                  <span className="muted">{demo ? (hop ? networks[hop.chain].label : 'Pending') : 'Awaiting transaction evidence'}</span>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );
}

function InteractiveFlowStage({ trace, demo }: { trace: LoopTrace; demo: boolean }) {
  const uid = useId();
  const loop = loops.find(({ kind }) => kind === trace.kind)!;
  const hops = [trace.origin, trace.reactive, trace.callback];
  const hopChains: [Network, Network, Network] = [
    trace.origin?.chain ?? defaultHopChain(trace.kind, 0),
    trace.reactive?.chain ?? defaultHopChain(trace.kind, 1),
    trace.callback?.chain ?? defaultHopChain(trace.kind, 2),
  ];
  const delta1 = elapsed(trace.origin, trace.reactive);
  const delta2 = elapsed(trace.reactive, trace.callback);
  const total = elapsed(trace.origin, trace.callback);
  const hasPending = hops.some((hop) => !hop);
  const tone = hasPending ? 'warn' : 'active';

  const railGradId = `${uid}-rail-grad`;
  const warnGradId = `${uid}-warn-grad`;

  return (
    <div className="le-stage" data-tone={tone}>
      <div className="le-stage__header">
        <div>
          <h3 className="le-stage__title">{loop.title}</h3>
          <p className="le-stage__desc">{eventNarrative(trace, total)}</p>
        </div>
        <div className="le-stage__pills">
          {total !== null && total >= 0 && (
            <span className="le-pill le-pill--accent num">
              <Clock3 size={13} aria-hidden />
              {total} s end-to-end
            </span>
          )}
          {hasPending && (
            <span className="le-pill le-pill--warn">Waiting for confirmation</span>
          )}
        </div>
      </div>

      {/* Visual Animated Rail & Chain Medallions */}
      <div className="le-rail" aria-label={`${loop.title} flow diagram`}>
        <svg className="le-rail__svg" viewBox="0 0 840 96" preserveAspectRatio="none" aria-hidden>
          <defs>
            <linearGradient id={railGradId} x1="140" y1="48" x2="700" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#60a5fa" />
              <stop offset="50%" stopColor="#62d0ff" />
              <stop offset="100%" stopColor="#91e6d7" />
            </linearGradient>
            <linearGradient id={warnGradId} x1="140" y1="48" x2="700" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#60a5fa" />
              <stop offset="55%" stopColor="#f0c98e" />
              <stop offset="100%" stopColor="#ffe0ad" />
            </linearGradient>
          </defs>
          {/* Base rail groove aligned to column centers (16.67%, 50%, 83.33%) */}
          <path d="M140 48 H700" stroke="rgb(255 248 236 / 0.1)" strokeWidth="6" strokeLinecap="round" fill="none" />
          {/* Active gradient rail */}
          <path
            key={trace.id}
            className="le-rail__lit"
            d="M140 48 H700"
            stroke={`url(#${tone === 'warn' ? warnGradId : railGradId})`}
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
            pathLength={1}
          />
          {/* Traveling settlement pulse */}
          <circle className="le-rail__pulse-halo" r="8" fill={tone === 'warn' ? '#f0c98e' : '#62d0ff'} opacity="0.28">
            <animateMotion dur="3.4s" repeatCount="indefinite" path="M140 48 H700" />
          </circle>
          <circle className="le-rail__pulse-core" r="3.6" fill="#fff8ec">
            <animateMotion dur="3.4s" repeatCount="indefinite" path="M140 48 H700" />
          </circle>
        </svg>

        <ol className="le-nodes">
          {hops.map((hop, index) => {
            const chain = hopChains[index];
            const prevDelta = index === 1 ? delta1 : index === 2 ? delta2 : null;
            return (
              <li key={STAGES[index]} className="le-node-slot">
                {index > 0 && (
                  <span className="le-delta">
                    <ArrowRight size={12} aria-hidden />
                    <span className="num">{formatDelta(prevDelta) ?? '—'}</span>
                  </span>
                )}
                <div className={`le-node${!hop ? ' le-node--pending' : ''}`} data-chain={chain}>
                  <div className="le-medallion" data-chain={chain} aria-hidden>
                    <ChainGlyph chain={chain} size={24} boltFill="#fff8ec" />
                  </div>
                  <div className="le-node__card">
                    <div className="le-node__meta">
                      <span className="le-node__step">
                        <span className="le-step-num">{index + 1}</span>
                        {STAGES[index]}
                      </span>
                      {hop?.timestamp != null && (
                        <span className="le-node__clock mono num">{formatClock(hop.timestamp * 1000)}</span>
                      )}
                    </div>
                    <strong className="le-node__action">{loop.stages[index]}</strong>
                    <div className="le-node__link">
                      {hop?.hash ? (
                        <TxLink network={hop.chain} hash={hop.hash}>{networks[hop.chain].label}</TxLink>
                      ) : (
                        <span className="le-node__pending-text">
                          {demo ? (hop ? networks[hop.chain].label : 'Pending') : 'Awaiting evidence'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </div>

    </div>
  );
}

export function PlanTimeline({ plan, simulatedTraces }: { plan: Plan; simulatedTraces?: LoopTrace[] }) {
  const timeline = useTimeline(plan);
  return (
    <LoopTimeline
      traces={simulatedTraces ?? timeline.data?.traces ?? []}
      demo={plan.demo}
      loading={!plan.demo && timeline.isPending}
      incomplete={!!timeline.data?.incomplete || timeline.isError}
      retry={() => { void timeline.refetch(); }}
    />
  );
}

function LoopTimeline({ traces, demo, loading, incomplete, retry }: {
  traces: LoopTrace[];
  demo: boolean;
  loading: boolean;
  incomplete: boolean;
  retry?: () => void;
}) {
  // Display tabs in chronological order (Proof of life -> Claim -> Home payout -> Cross-chain payout),
  // defaulting to the latest recorded milestone (traces[0]).
  const chronological = [...traces].sort((a, b) => {
    const aTime = a.callback?.timestamp ?? a.reactive?.timestamp ?? a.origin?.timestamp;
    const bTime = b.callback?.timestamp ?? b.reactive?.timestamp ?? b.origin?.timestamp;
    if (aTime != null && bTime != null && aTime !== bTime) return aTime - bTime;
    return LOOP_ORDER[a.kind] - LOOP_ORDER[b.kind];
  });

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const activeTrace = chronological.find((item) => item.id === selectedId) ?? traces[0] ?? null;

  return (
    <section className="pn-card pn-timeline" aria-labelledby="loop-title">
      <div className="pn-card-head">
        <div>
          <h2 id="loop-title">What happened, step by step</h2>
          <p className="pn-note le-subtitle">
            {demo
              ? 'Each step of this demo plan, simulated in your browser. Technically, each is a Reactive loop: an on-chain event, Reactive’s reaction, then a callback.'
              : 'Each automatic step of this plan, from the owner’s activity to the final payout. Technically, each is a Reactive loop: an on-chain event, Reactive’s reaction, then a callback, with a link to every transaction.'}
          </p>
        </div>
        {incomplete && retry && <button type="button" className="pn-text-button" onClick={retry}>Refresh</button>}
      </div>

      {incomplete && <p className="pn-note" role="status">Some transaction history is temporarily unavailable.</p>}
      {loading && <p className="pn-note" role="status">Loading transaction history…</p>}
      {!loading && !traces.length && <p className="pn-note">The timeline fills as Reactive completes each step.</p>}

      {activeTrace && (
        <div className="le-explorer">
          {chronological.length > 1 && (
            <div className="le-tabs" role="tablist" aria-label="Recorded Reactive loops">
              {chronological.map((trace, idx) => {
                const loop = loops.find(({ kind }) => kind === trace.kind)!;
                const total = elapsed(trace.origin, trace.callback);
                const selected = trace.id === activeTrace.id;
                const done = Boolean(trace.origin && trace.reactive && trace.callback);
                const startChain = trace.origin?.chain ?? defaultHopChain(trace.kind, 0);
                const endChain = trace.callback?.chain ?? defaultHopChain(trace.kind, 2);
                return (
                  <button
                    key={trace.id}
                    type="button"
                    role="tab"
                    className="le-tab"
                    aria-selected={selected}
                    onClick={() => setSelectedId(trace.id)}
                  >
                    <span className="le-tab__top">
                      <span className={`le-tab__index${done ? ' is-done' : ''}`}>
                        {done ? <Check size={11} aria-hidden /> : String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="le-tab__chains" aria-hidden>
                        <ChainGlyph chain={startChain} size={13} boltFill={selected ? '#fff8ec' : 'var(--cm-reactive-bolt)'} />
                        <ArrowRight size={10} />
                        <ChainGlyph chain="lasna" size={13} boltFill={selected ? '#fff8ec' : 'var(--cm-reactive-bolt)'} />
                        <ArrowRight size={10} />
                        <ChainGlyph chain={endChain} size={13} boltFill={selected ? '#fff8ec' : 'var(--cm-reactive-bolt)'} />
                      </span>
                      {total !== null && total >= 0 && <span className="le-tab__time num">{total}s</span>}
                    </span>
                    <strong className="le-tab__title">{loop.title}</strong>
                  </button>
                );
              })}
            </div>
          )}

          <InteractiveFlowStage key={activeTrace.id} trace={activeTrace} demo={demo} />

          {/* Compact all-loops ledger for one-click verification of every transaction hash */}
          {chronological.length > 1 && (
            <div className="le-ledger" aria-label="All recorded loop transactions">
              <div className="le-ledger__head">
                <span>All recorded loops</span>
                <span className="mono">{chronological.length} loops verified</span>
              </div>
              <ol className="le-ledger__rows">
                {chronological.map((trace, idx) => {
                  const loop = loops.find(({ kind }) => kind === trace.kind)!;
                  const hops = [trace.origin, trace.reactive, trace.callback];
                  const total = elapsed(trace.origin, trace.callback);
                  const isActive = trace.id === activeTrace.id;
                  return (
                    <li key={trace.id} className={`le-ledger__row${isActive ? ' is-active' : ''}`}>
                      <button
                        type="button"
                        className="le-ledger__select"
                        onClick={() => setSelectedId(trace.id)}
                        aria-pressed={isActive}
                      >
                        <span className="le-ledger__num mono">{String(idx + 1).padStart(2, '0')}</span>
                        <span className="le-ledger__name">{loop.title}</span>
                        {total !== null && total >= 0 && <span className="le-ledger__dur num">{`${total}s`}</span>}
                      </button>
                      <div className="le-ledger__hops">
                        {hops.map((hop, hopIndex) => {
                          const chain = hop?.chain ?? defaultHopChain(trace.kind, hopIndex);
                          return (
                            <span key={STAGES[hopIndex]} className="le-ledger__hop">
                              {hopIndex > 0 && <ArrowRight size={12} className="le-ledger__arrow" aria-hidden />}
                              <ChainGlyph chain={chain} size={14} boltFill="var(--cm-reactive-bolt)" />
                              {hop?.hash ? (
                                <TxLink network={hop.chain} hash={hop.hash}>{loop.stages[hopIndex]}</TxLink>
                              ) : (
                                <span className="muted">{loop.stages[hopIndex]}</span>
                              )}
                            </span>
                          );
                        })}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
