// "From the plan to the payout.": a light sheet with big rounded corners rises over the night. A wide frame looks
// out over the terraces at golden hour; on it, a glass card shows what each of the three steps looks like in the
// app. The steps under the frame advance on their own while in view (a thin line fills under the active one);
// hovering the section pauses it, and picking a step shows it. Reduced motion: no auto-advance.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowRight, Check, Clock3, Hand } from 'lucide-react';
import { DocsLink } from '../../components/DocsLink';
import { CountdownRing } from '../plan/CountdownRing';
import { formatDay } from '../plan/time';
import { useMedia } from '../../components/useMedia';
import { SplitWords } from './motion';
import { useInView } from './useInView';
import { BASE } from '../../lib/asset';
import { HEIRS } from './payoutHeirs';

const STEPS = [
  { title: 'Set up your plan', line: 'Choose heirs and shares, three trusted contacts, and how long to wait. You approve once: one Base transaction sets up both chains.' },
  { title: 'Show you’re still here', line: 'Press “I’m still here” now and then, or just use your wallet: WETH or USDC transfers on Base or Unichain count. Plain ETH doesn’t.' },
  { title: 'Let Reactive handle the rest', line: 'Go quiet and the payout countdown starts, or sooner if two of your three trusted contacts confirm. You can still cancel; then Reactive pays every heir on each chain.' },
];

const PERIOD = 180 * 86400;
const TITLE = 'From the plan to the payout.';

function HeirsUi() {
  return (
    <div className="sf-ui">
      <p className="sf-ui__head"><span>Your heirs</span><span className="sf-ui__muted">Example split</span></p>
      <ul className="sf-ui__rows">
        {HEIRS.map((h) => (
          <li key={h.name} style={{ '--c': h.color } as CSSProperties}>
            <span className="sf-ui__avatar" aria-hidden>{h.name[0]}</span>
            <span className="sf-ui__who"><b>{h.name}</b><span className="mono">{h.addr}</span></span>
            <span className="sf-ui__pct num">{h.pct}%</span>
          </li>
        ))}
      </ul>
      <div className="sf-ui__bar" aria-hidden>
        {HEIRS.map((h) => <span key={h.name} style={{ flexGrow: h.pct, background: h.color }} />)}
      </div>
      <p className="sf-ui__foot"><Clock3 aria-hidden /> 6-month waiting time</p>
    </div>
  );
}

function StillHereUi() {
  const [until] = useState(() => formatDay(Date.now() + PERIOD * 1000));
  return (
    <div className="sf-ui sf-ui--ring">
      <p className="sf-ui__head"><span>Family plan</span><span className="sf-ui__ok"><Check aria-hidden /> Restarted</span></p>
      <div className="sf-ui__ring">
        <CountdownRing status="active" secondsLeft={PERIOD} periodSeconds={PERIOD} />
      </div>
      <p className="sf-ui__note">The waiting time ends around {until}.</p>
      <span className="sf-ui__btn" aria-hidden><Hand /> I’m still here</span>
    </div>
  );
}

function SentUi() {
  return (
    <div className="sf-ui">
      <p className="sf-ui__sent"><span className="sf-ui__tick" aria-hidden><Check /></span>{HEIRS.length} heirs paid across both chains</p>
      <ul className="sf-ui__rows sf-ui__rows--paid">
        {HEIRS.map((h) => (
          <li key={h.name} style={{ '--c': h.color } as CSSProperties}>
            <span className="sf-ui__avatar" aria-hidden>{h.name[0]}</span>
            <span className="sf-ui__who"><b>{h.name}</b><span>{h.pct}% share</span></span>
            <span className="sf-ui__amt num">{h.eth} ETH</span>
            <Check className="sf-ui__paid" aria-label="Received" />
          </li>
        ))}
      </ul>
      <p className="sf-ui__foot sf-ui__foot--link">Base Sepolia and Unichain Sepolia</p>
    </div>
  );
}

const SCREENS = [HeirsUi, StillHereUi, SentUi];

export function StepsFrame() {
  const [ref, seen] = useInView<HTMLElement>(0.08);
  const [active, setActive] = useState(0);
  const [inView, setInView] = useState(false);
  const [paused, setPaused] = useState(false);
  const still = useMedia('(prefers-reduced-motion: reduce)');
  const section = useRef<HTMLElement | null>(null);

  // Auto-advance only while the frame is on screen.
  useEffect(() => {
    const el = section.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const playing = seen && inView && !paused && !still;
  const words = TITLE.split(' ').length;

  return (
    <section
      ref={(node) => { ref.current = node; section.current = node; }}
      className="lp-section sf"
      aria-labelledby="sf-title"
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') setPaused(true); }}
      onPointerLeave={() => setPaused(false)}
    >
      <header className="lp-head">
        <h2 id="sf-title" className="lp-h2" aria-label={TITLE}>
          <SplitWords text={TITLE} seen={seen} />
        </h2>
      </header>

      <div className={`sf-frame fade-up${seen ? ' is-seen' : ''}`} style={{ animationDelay: `${words * 60 + 120}ms` }}>
        <img className="sf-frame__photo" src={`${BASE}landing/steps-frame.webp`} alt="" width={1920} height={1080} loading="lazy" decoding="async" />
        <div className="grain sf-frame__grain" aria-hidden />
        <div className="sf-frame__stack" aria-live="polite">
          {SCREENS.map((Screen, i) => (
            <div key={i} className={`sf-frame__screen glass-float${i === active ? ' is-on' : ''}`} aria-hidden={i !== active}>
              <Screen />
            </div>
          ))}
        </div>
        <span className="sf-frame__tag">Step {active + 1} of 3</span>
      </div>

      <ol className="sf-steps" aria-label="The three steps">
        {STEPS.map((s, i) => (
          <li key={s.title} className={`rise-in${seen ? ' is-seen' : ''}`} style={{ animationDelay: `${words * 60 + 260 + i * 110}ms` }}>
            <button
              type="button"
              className="sf-step"
              aria-current={i === active ? 'step' : undefined}
              onClick={() => setActive(i)}
            >
              <span className="sf-step__num" aria-hidden>{i + 1}</span>
              <span className="sf-step__text">
                <span className="sf-step__title">{s.title}</span>
                <span className="sf-step__line">{s.line}</span>
              </span>
              <span className="sf-step__track" aria-hidden>
                {i === active && (
                  <span
                    key={`${active}`}
                    className="sf-step__fill"
                    data-playing={playing || undefined}
                    data-still={still || undefined}
                    onAnimationEnd={() => setActive((a) => (a + 1) % STEPS.length)}
                  />
                )}
              </span>
            </button>
          </li>
        ))}
      </ol>

      <p className="sf-more">
        <DocsLink className="home-arrowlink">Read the full explanation <ArrowRight aria-hidden /></DocsLink>
      </p>
    </section>
  );
}
