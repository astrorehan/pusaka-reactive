// The Loop Explorer: pick one of the five Reactive loops, then what starts it and what it ends in. The rail shows
// the route: which chain each hop runs on (Base blue, Reactive's gradient, Unichain pink), and turns orange for a
// fallback or for activity that does not count. Below it: the facts, the steps and the recorded transactions.
// The frame is always dark. On a narrow stage the rail turns vertical so every label stays readable.
import { useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Globe, Play, UserRound, UsersRound } from 'lucide-react';
import { ChainGlyph } from '../../components/ChainMark';
import { BASE } from '../../lib/asset';
import { networks, transactionUrl } from '../../lib/pusaka/chains';
import { recordedLoops } from '../../lib/pusaka/recordedDemo';
import { FLOWS, type Flow, type FlowRoute, type Party } from './flows';
import { RichText } from './richText';

const BOLT = '#fff8ec';

/** Rail colours on the dark frame, one per chain, with Reactive's own two-tone. */
const INK: Record<Party, [string, string]> = {
  base: ['#2f6bff', '#2f6bff'],
  lasna: ['#62d0ff', '#9d8cff'],
  unichain: ['#f50db4', '#f50db4'],
  owner: ['#e3ca8e', '#e3ca8e'],
  contacts: ['#e3ca8e', '#e3ca8e'],
  anyone: ['#e3ca8e', '#e3ca8e'],
};

const PARTY_LABEL: Record<Party, string> = {
  base: networks.base.label,
  lasna: networks.lasna.label,
  unichain: networks.unichain.label,
  owner: 'Owner',
  contacts: 'Trusted contacts',
  anyone: 'Anyone',
};

const HOP_LABEL = { origin: 'Origin', reactive: 'Reactive', callback: 'Callback' } as const;

/** Where each socket sits along the rail, for two or three hops. */
const SPOTS = { 2: [30, 70], 3: [22, 50, 78] } as Record<number, number[]>;

function PartyGlyph({ party, size = 20 }: { party: Party; size?: number }) {
  if (party === 'owner') return <UserRound size={size} aria-hidden />;
  if (party === 'contacts') return <UsersRound size={size} aria-hidden />;
  if (party === 'anyone') return <Globe size={size} aria-hidden />;
  return <ChainGlyph chain={party} size={size} boltFill={BOLT} />;
}

const WARN_RAIL = '#b9500e 0%, #f38a36 55%, #ffd09b 100%';

/** The lit rail: each chain's colour at its socket, blending in between. Orange for a fallback. */
function railGradient(route: FlowRoute) {
  if (route.tone === 'warn') return WARN_RAIL;
  const spots = SPOTS[route.hops.length];
  const stops = [`${INK[route.from.party][0]} 0%`];
  route.hops.forEach((hop, index) => {
    const [a, b] = INK[hop.chain];
    const at = spots[index];
    stops.push(a === b ? `${a} ${at}%` : `${a} ${at - 5}%, ${b} ${at + 5}%`);
  });
  stops.push(`${INK[route.to.party][1]} 100%`);
  return stops.join(', ');
}

function Bank({ side, flow, value, onPick }: {
  side: 'left' | 'right'; flow: Flow; value: string; onPick: (id: string) => void;
}) {
  const id = useId();
  const bank = flow[side];
  return (
    <div className={`lx-bank lx-bank--${side}`} role="group" aria-labelledby={id}>
      <p className="docs-kicker" id={id}>{bank.label}</p>
      <div className="lx-options">
        {bank.choices.map((choice) => (
          <button key={choice.id} type="button" className="lx-option" aria-pressed={choice.id === value}
            data-warn={choice.warn ? '' : undefined} onClick={() => onPick(choice.id)}>
            <span className="lx-option__dot" aria-hidden />
            <span>
              <span className="lx-option__label">{choice.label}</span>
              <small>{choice.sub}</small>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Stage({ route, routeKey }: { route: FlowRoute; routeKey: string }) {
  const spots = SPOTS[route.hops.length];
  const description = `${route.from.text}, then ${route.hops.map((hop) => `${hop.label} on ${networks[hop.chain].label}`).join(', then ')}, ending in: ${route.to.text}.`;
  return (
    <figure className="lx-stage">
      <div className="lx-canvas" data-tone={route.tone} data-hops={route.hops.length}
        style={{ '--lx-rail': `linear-gradient(var(--lx-dir), ${railGradient(route)})` } as CSSProperties}
        role="img" aria-label={description}>
        <span className="lx-end lx-end--start">
          <span className="lx-end__badge" data-party={route.from.party} title={PARTY_LABEL[route.from.party]}>
            <PartyGlyph party={route.from.party} />
          </span>
          <span className="lx-end__text">{route.from.text}</span>
        </span>
        <div className="lx-track" aria-hidden>
          <span className="lx-rail" />
          <span className="lx-rail lx-rail--lit" key={routeKey} />
          <span className="lx-pulse" />
          <ol className="lx-hops" key={`hops-${routeKey}`}>
            {route.hops.map((hop, index) => (
              <li key={index} className="lx-hop" data-side={index % 2 === 0 ? 'up' : 'down'}
                style={{ '--at': `${spots[index]}%`, '--i': index, '--lx-socket': INK[hop.chain][0] } as CSSProperties}>
                <span className="lx-socket" />
                <span className="lx-chip">
                  <span className="lx-chip__num">{index + 1}</span>
                  <span className="lx-chip__chain" title={networks[hop.chain].label}>
                    <ChainGlyph chain={hop.chain} size={14} boltFill={BOLT} />
                  </span>
                  <span className="lx-chip__label">{hop.label}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
        <span className="lx-end lx-end--end">
          <span className="lx-end__badge" data-party={route.to.party} title={PARTY_LABEL[route.to.party]}>
            <PartyGlyph party={route.to.party} />
          </span>
          <span className="lx-end__text">{route.to.text}</span>
        </span>
      </div>
      <figcaption className="lx-caption" aria-live="polite">
        <span>{route.from.text}</span>
        <ArrowRight aria-hidden />
        <span>{route.to.text}</span>
      </figcaption>
    </figure>
  );
}

function Evidence({ flow }: { flow: Flow }) {
  const trace = recordedLoops[flow.id];
  const hops = (['origin', 'reactive', 'callback'] as const).map((key) => ({ key, hop: trace[key] }));
  return (
    <div className="lx-chain-links" role="group" aria-label={`${flow.title}: the recorded transactions`}>
      <span className="lx-chain-links__label">See it on-chain</span>
      {hops.map(({ key, hop }) => (
        <a key={key} className="lx-tx" href={transactionUrl(hop.chain, hop.hash)} target="_blank" rel="noreferrer"
          aria-label={`${HOP_LABEL[key]} transaction on ${networks[hop.chain].label} (opens the explorer)`}>
          <ChainGlyph chain={hop.chain} size={14} boltFill={BOLT} />
          <span>{HOP_LABEL[key]}</span>
          <ArrowUpRight aria-hidden />
        </a>
      ))}
    </div>
  );
}

export function LoopExplorer() {
  const [index, setIndex] = useState(0);
  const flow = FLOWS[index];
  const [choice, setChoice] = useState({ left: flow.left.choices[0].id, right: flow.right.choices[0].id });
  const route = flow.resolve(choice.left, choice.right);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const routeKey = `${flow.id}:${choice.left}:${choice.right}`;

  function pickTab(next: number, focus = false) {
    const target = FLOWS[next];
    setIndex(next);
    setChoice({ left: target.left.choices[0].id, right: target.right.choices[0].id });
    if (focus) tabs.current[next]?.focus();
  }

  function onTabKey(event: KeyboardEvent<HTMLButtonElement>) {
    const last = FLOWS.length - 1;
    const next = event.key === 'ArrowRight' ? (index === last ? 0 : index + 1)
      : event.key === 'ArrowLeft' ? (index === 0 ? last : index - 1)
        : event.key === 'Home' ? 0 : event.key === 'End' ? last : null;
    if (next === null) return;
    event.preventDefault();
    pickTab(next, true);
  }

  return (
    <section className="lx" id="loop-explorer" aria-labelledby="loop-explorer-title">
      <h2 className="sr-only" id="loop-explorer-title">Loop Explorer</h2>
      <div className="lx-frame">
        <img className="lx-frame__art" src={`${BASE}landing/terrace-engraving.webp`} alt="" width={1280} height={853}
          loading="lazy" decoding="async" />
        <div className="lx-tabs" role="tablist" aria-label="Reactive loops">
          {FLOWS.map((item, i) => (
            <button key={item.id} ref={(node) => { tabs.current[i] = node; }} type="button" role="tab" className="lx-tab"
              id={`lx-tab-${item.id}`} aria-selected={i === index} aria-controls="lx-panel" tabIndex={i === index ? 0 : -1}
              onClick={() => pickTab(i)} onKeyDown={onTabKey}>
              {item.title}
            </button>
          ))}
        </div>

        <div className="lx-panel" id="lx-panel" role="tabpanel" aria-labelledby={`lx-tab-${flow.id}`}>
          <div className="lx-grid">
            <Bank side="left" flow={flow} value={choice.left} onPick={(left) => setChoice({ ...choice, left })} />
            <Stage route={route} routeKey={routeKey} />
            <Bank side="right" flow={flow} value={choice.right} onPick={(right) => setChoice({ ...choice, right })} />
          </div>

          <div className="lx-summary">
            <div className="lx-facts">
              <ul className="lx-tags" aria-label="Key facts">
                {route.tags.map((tag) => <li key={tag.text} className="lx-tag" data-tone={tag.tone}>{tag.text}</li>)}
              </ul>
              <ol className="lx-steps">
                {route.steps.map((step, i) => (
                  <li key={i}><strong>{step.actor}</strong> <RichText text={step.text} /></li>
                ))}
              </ol>
              <p className="lx-note"><RichText text={route.note} /></p>
            </div>
            <div className="lx-cta">
              <Link className="lx-btn lx-btn--primary" to={{ hash: `#${route.spec}` }}>
                Read the spec <ArrowRight aria-hidden />
              </Link>
              <Link className="lx-btn" to="/demo"><Play aria-hidden /> Open the demo</Link>
              <Evidence flow={flow} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
