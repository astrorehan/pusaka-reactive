// "Five loops keep the plan running.": the five Reactive loops on one night stage, drawn across the three chains
// they touch. Each loop is the recorded testnet run: the transaction that started it, the Reactive transaction on
// Lasna and the callback it delivered, each opening its explorer. As in the steps above, the loops advance on
// their own while in view, hovering pauses them, and picking one shows it. Every loop uses the same three rows
// and the facts share one grid cell, so switching never changes the height. Reduced motion: no auto-advance and
// no travelling pulse.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { Activity, ArrowRight, ArrowUpRight, Boxes, Clock3, GitBranch, Send } from 'lucide-react';
import { ChainGlyph } from '../../components/ChainMark';
import { useMedia } from '../../components/useMedia';
import { BASE } from '../../lib/asset';
import { shortAddress } from '../../lib/format';
import { networks, transactionUrl } from '../../lib/pusaka/chains';
import { loops } from '../../lib/pusaka/loops';
import { recordedLoops } from '../../lib/pusaka/recordedDemo';
import type { Network } from '../../lib/pusaka/types';
import { SplitWords } from './motion';
import { useInView } from './useInView';
import './loops.css';

const TITLE = 'Five loops keep the plan running.';
const CHAINS: Network[] = ['base', 'lasna', 'unichain'];
const ICONS = { vault: Boxes, heartbeat: Activity, claim: Clock3, payout: Send, satellite: GitBranch };
const BOLT = '#fff8ec';

// A short line under each loop's name, and the one fact the stage adds while the loop is shown.
const COPY = {
  vault: {
    line: 'Registering on Base creates your Unichain vault.',
    fact: 'The vault’s address is fixed on Base before the vault exists, so money sent there early is kept.',
  },
  heartbeat: {
    line: 'Activity on either chain restarts the wait.',
    fact: 'An outgoing WETH or USDC transfer, a vault deposit, a check-in or a fee top-up counts. Plain ETH sends do not.',
  },
  claim: {
    line: 'A long silence opens the claim.',
    fact: 'Checks speed up as the deadline nears: about every 3 hours, then every 18 minutes, then every 2 minutes.',
  },
  payout: {
    line: 'After the review, heirs are paid on Base.',
    fact: 'WETH and USDC you approved can stay in your wallet until then. The payout collects them and splits them.',
  },
  satellite: {
    line: 'The Base payout also pays out on Unichain.',
    fact: 'Both chains hold the same fingerprint of the split (distributionHash), so Unichain pays exactly the shares Base paid.',
  },
} as const;

const TRACES = loops.map((loop) => ({ loop, trace: recordedLoops[loop.kind] }));

interface Box { w: number; h: number }
interface Point { x: number; y: number }

/** The map's size in pixels, so the beams are drawn in the same units as the nodes they join. */
function useBox<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [box, setBox] = useState<Box>({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setBox({ w: Math.round(width), h: Math.round(height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, box] as const;
}

// Three chain columns and three rows (start, Reactive, callback), each node at the centre of its cell.
const cell = (col: number, row: number, { w, h }: Box): Point => ({ x: (w * (col * 2 + 1)) / 6, y: (h * (row * 2 + 1)) / 6 });
const beam = (a: Point, b: Point) => {
  const mid = (a.y + b.y) / 2;
  return `M${a.x} ${a.y} C${a.x} ${mid} ${b.x} ${mid} ${b.x} ${b.y}`;
};

export function ReactiveLoops() {
  const [ref, seen] = useInView<HTMLElement>(0.08);
  const section = useRef<HTMLElement | null>(null);
  const [mapRef, box] = useBox<HTMLDivElement>();
  const [active, setActive] = useState(0);
  const [inView, setInView] = useState(false);
  const [paused, setPaused] = useState(false);
  const still = useMedia('(prefers-reduced-motion: reduce)');
  const wide = useMedia('(min-width: 760px)');

  // Auto-advance only while the stage is on screen.
  useEffect(() => {
    const el = section.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const playing = seen && inView && !paused && !still;

  const { loop, trace } = TRACES[active];
  const hops = [trace.origin, trace.reactive, trace.callback];
  const points = hops.map((hop, row) => cell(CHAINS.indexOf(hop.chain), row, box));
  const span = trace.callback.timestamp - trace.origin.timestamp;

  return (
    <section
      ref={(node) => { ref.current = node; section.current = node; }}
      className="lp-section rl"
      aria-labelledby="rl-title"
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') setPaused(true); }}
      onPointerLeave={() => setPaused(false)}
    >
      <header className="lp-head">
        <h2 id="rl-title" className="lp-h2" aria-label={TITLE}><SplitWords text={TITLE} seen={seen} /></h2>
        <p className={`lp-sub fade-up${seen ? ' is-seen' : ''}`} style={{ animationDelay: '360ms' }}>
          Under the hood: Reactive watches Base and Unichain and answers with callbacks (automatic transactions), so no
          server or company has to stay online. Each step below is a real transaction from our testnet run.
        </p>
      </header>

      <div className={`rl-stage fade-up${seen ? ' is-seen' : ''}`} style={{ animationDelay: '440ms' }} data-live={playing || undefined}>
        <img className="rl-stage__art" src={`${BASE}landing/terrace-engraving.webp`} alt="" width={1280} height={853} loading="lazy" decoding="async" />
        <ul className="rl-chains" aria-hidden>
          {CHAINS.map((chain) => (
            <li key={chain}><ChainGlyph chain={chain} size={18} boltFill={BOLT} /> {networks[chain].label}</li>
          ))}
        </ul>

        <div ref={mapRef} className="rl-map">
          <span className="rl-lane" style={{ '--col': 0 } as CSSProperties} aria-hidden />
          <span className="rl-lane" style={{ '--col': 1 } as CSSProperties} aria-hidden />
          <span className="rl-lane" style={{ '--col': 2 } as CSSProperties} aria-hidden />
          {wide && box.w > 0 && (
            <svg key={`beams-${loop.kind}`} className="rl-beams" width={box.w} height={box.h} viewBox={`0 0 ${box.w} ${box.h}`} aria-hidden>
              {[0, 1].map((i) => {
                const d = beam(points[i], points[i + 1]);
                return (
                  <g key={i}>
                    <path className="rl-beam" d={d} pathLength={100} style={{ '--i': i } as CSSProperties} />
                    <path className={`rl-pulse rl-pulse--${i + 1}`} d={d} pathLength={100} />
                  </g>
                );
              })}
            </svg>
          )}
          <ol key={`hops-${loop.kind}`} className="rl-hops" aria-label={`${loop.title}, as recorded on testnet`}>
            {hops.map((hop, row) => (
              <li key={row} className="rl-hop" style={{ '--col': CHAINS.indexOf(hop.chain), '--row': row } as CSSProperties}>
                <a className="rl-node" href={transactionUrl(hop.chain, hop.hash)} target="_blank" rel="noreferrer">
                  <span className="rl-node__glyph"><ChainGlyph chain={hop.chain} size={16} boltFill={BOLT} /></span>
                  <span className="rl-node__text">
                    <b>{loop.stages[row]}</b>
                    <span>
                      <span className="rl-node__chain">{networks[hop.chain].label}, </span>
                      <span className="mono">{shortAddress(hop.hash, 6, 4)}</span>
                    </span>
                  </span>
                  <ArrowUpRight className="rl-node__go" aria-hidden />
                </a>
              </li>
            ))}
          </ol>
        </div>

        <div className="rl-foot">
          <div className="rl-facts">
            {TRACES.map(({ loop: l }, i) => (
              <p key={l.kind} className={`rl-fact${i === active ? ' is-on' : ''}`} aria-hidden={i !== active}>{COPY[l.kind].fact}</p>
            ))}
          </div>
          {span >= 0 && <p className="rl-time"><b className="num">{span} s</b> from the first block to the callback</p>}
        </div>
      </div>

      <ol className="rl-steps" aria-label="The five loops">
        {TRACES.map(({ loop: l }, i) => {
          const Icon = ICONS[l.kind];
          return (
            <li key={l.kind} className={`rise-in${seen ? ' is-seen' : ''}`} style={{ animationDelay: `${520 + i * 90}ms` }}>
              <button type="button" className="rl-step" aria-current={i === active ? 'step' : undefined} onClick={() => setActive(i)}>
                <span className="rl-step__icon" aria-hidden><Icon /></span>
                <span className="rl-step__text">
                  <span className="rl-step__title">{l.title}</span>
                  <span className="rl-step__line">{COPY[l.kind].line}</span>
                </span>
                <span className="rl-step__track" aria-hidden>
                  {i === active && (
                    <span
                      key={active}
                      className="rl-step__fill"
                      data-playing={playing || undefined}
                      data-still={still || undefined}
                      onAnimationEnd={() => setActive((a) => (a + 1) % TRACES.length)}
                    />
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <p className="sf-more">
        <Link to="/demo" className="home-arrowlink">Watch the loops run in the demo <ArrowRight aria-hidden /></Link>
      </p>
    </section>
  );
}
