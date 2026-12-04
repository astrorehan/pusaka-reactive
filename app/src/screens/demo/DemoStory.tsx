import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowUpRight, Check, CircleSlash, Hand, LoaderCircle, Pause, Play, RotateCcw, Send, ShieldCheck, UserCheck } from 'lucide-react';
import { Button, ButtonLink } from '../../components/Button';
import { ChainBadge, ChainGlyph } from '../../components/ChainMark';
import { heirColor } from '../../lib/format';
import { demoDefault, networks, transactionUrl } from '../../lib/pusaka/chains';
import { planPath } from '../../lib/pusaka/paths';
import { recordedLoops, recordedPlan } from '../../lib/pusaka/recordedDemo';
import type { Network } from '../../lib/pusaka/types';
import { SegThumb, Swap, Tween } from '../../components/Motion';
import { LoopSequence } from '../plan/LoopTimeline';
import { act, canAct, createSim, deadline, REVIEW, reviewEnd, simHeirs, WAIT, step, type Action, type Anchor, type Flight, type Sim } from './simulator';
import '../plan/plan.css';
import './demo.css';

const SPEEDS = [1, 3] as const;
const STATUS = { active: 'Active', review: 'Payout countdown', paying: 'Paying out', paid: 'Heirs paid' } as const;
const TONE: Record<Flight['tone'], string> = {
  vault: '#c2aaff', heartbeat: '#8ee3d4', claim: '#ffc978', payout: '#f0c98e', coin: '#f0c98e',
};

function useSimulation() {
  // The model is a mutable store; `frame` re-renders it after each step.
  const [sim, setSim] = useState(createSim);
  const [, setFrame] = useState(0);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [paused, setPaused] = useState(false);
  const settings = useRef({ sim, speed, paused });
  useEffect(() => { settings.current = { sim, speed, paused }; }, [sim, speed, paused]);

  useEffect(() => {
    let last = performance.now();
    let raf = requestAnimationFrame(function frame(time) {
      const dt = Math.min(0.1, (time - last) / 1000);
      last = time;
      const current = settings.current;
      if (!current.paused) {
        step(current.sim, dt * current.speed);
        setFrame((value) => value + 1);
      }
      raf = requestAnimationFrame(frame);
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  const perform = useCallback((action: Action) => {
    act(settings.current.sim, action);
    setFrame((value) => value + 1);
  }, []);
  const restart = useCallback(() => {
    const next = createSim();
    settings.current = { ...settings.current, sim: next, paused: false };
    setSim(next);
    setPaused(false);
  }, []);

  return { sim, speed, setSpeed, paused, setPaused, perform, restart };
}

function clock(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

function eth(value: number) {
  return value === 0 ? '0' : value.toFixed(3);
}

const ethLabel = (value: number) => `${eth(value)} ETH`;
const usdcLabel = (value: number) => `${value.toFixed(value % 1 ? 1 : 0)} USDC`;

export function DemoStory() {
  const { sim, speed, setSpeed, paused, setPaused, perform, restart } = useSimulation();
  const [stage, setStage] = useState<HTMLElement | null>(null);
  const [anchors] = useState(() => new Map<Anchor, HTMLElement>());
  const anchor = (id: Anchor) => (element: HTMLElement | null) => {
    if (element) anchors.set(id, element);
    else anchors.delete(id);
  };
  useEffect(() => { document.title = 'Live demo · Pusaka'; }, []);

  const reviewing = sim.status === 'review';
  const can = (action: Action) => canAct(sim, action);
  const contactsConfirmed = sim.contacts.filter(Boolean).length;

  return (
    <div className="ds enter">
      <header className="ds-intro">
        <h1>Watch a plan run itself.</h1>
        <p>
          Watch what happens to an inheritance plan when its owner goes quiet. It runs in your browser, with no real money.
          Do nothing and the heirs are paid on both chains, or step in as the owner and watch the plan wait. Under the hood
          it is one plan on Base, Reactive Lasna and Unichain, and each step links to its real testnet transaction.
        </p>
      </header>

      <div className="sim-layout">
        <section className="sim-stage" ref={setStage} aria-label="Simulated plan across three chains">
          <div className="sim-caption">
            <span className="sim-status swap" key={sim.status} data-status={sim.status}>{STATUS[sim.status]}</span>
            <p role="status" aria-live="polite"><Swap k={sim.caption}>{sim.caption}</Swap></p>
            {sim.status === 'paid'
              ? <Swap k="again"><Button type="button" variant="secondary" icon={<RotateCcw />} onClick={restart}>Run again</Button></Swap>
              : <span className="sim-clock num" aria-label={`Simulated time ${clock(sim.now)}`}>{clock(sim.now)}{paused && <Swap k="paused"> · paused</Swap>}</span>}
          </div>

          <div className="sim-net">
            <div className="sim-rail" aria-hidden />
            <ChainNode chain="base" anchorRef={anchor('base')} title="Pusaka plan">
              <PlanRing sim={sim} />
              <Vault refFn={anchor('vault:base')} label="Vault" amount={sim.vault.base} paid={sim.status === 'paid' || (sim.status === 'paying' && sim.vault.base === 0)} />
            </ChainNode>
            <ChainNode chain="lasna" anchorRef={anchor('lasna')} title="Automation">
              <CronRadar sim={sim} />
              <p className="sim-watch">Watches your wallet on both chains and the plan’s events. Contract: <span className="mono">PusakaReactive</span>.</p>
            </ChainNode>
            <ChainNode chain="unichain" anchorRef={anchor('unichain')} title="Unichain vault">
              <div className="sim-sat swap" key={sim.satellite} data-state={sim.satellite}>
                {sim.satellite === 'pending' ? <><LoaderCircle size={15} className="sim-spin" aria-hidden /> Being built by Reactive</>
                  : sim.satellite === 'open' ? <><Check size={15} aria-hidden /> Created by Reactive</> : <><Check size={15} aria-hidden /> Paid out</>}
              </div>
              <Vault refFn={anchor('vault:unichain')} label="Vault" amount={sim.vault.unichain} paid={sim.satellite === 'paid'} dim={sim.satellite === 'pending'} />
              <Swap as="p" k={sim.pledgedUsdc > 0} className="sim-pledge">{sim.pledgedUsdc
                ? <><span className="num">{sim.pledgedUsdc} USDC</span> pledged · still in your wallet</>
                : <>Pledged USDC collected and shared</>}</Swap>
            </ChainNode>
          </div>

          <ol className="sim-heirs" aria-label="Heirs">
            {simHeirs.map((heir, index) => {
              const got = sim.received[index];
              const fresh = sim.now - sim.landedAt[index] < 0.7;
              return (
                <li key={heir.name} ref={anchor(`heir:${index}`)} className={fresh ? 'is-landing' : undefined} style={{ '--heir': heirColor(index) } as CSSProperties}>
                  <div className="sim-heir-head"><span className="sim-petal" aria-hidden /><strong>{heir.name}</strong><span className="num">{heir.share}%</span></div>
                  <dl>
                    <div><dt><ChainGlyph chain="base" size={13} /> Base</dt><dd className="num" data-zero={got.base === 0}><Tween value={got.base} format={ethLabel} /></dd></div>
                    <div><dt><ChainGlyph chain="unichain" size={13} /> Unichain</dt><dd className="num" data-zero={got.unichain === 0}><Tween value={got.unichain} format={ethLabel} /></dd></div>
                    <div><dt>USDC</dt><dd className="num" data-zero={got.usdc === 0}><Tween value={got.usdc} format={usdcLabel} /></dd></div>
                  </dl>
                </li>
              );
            })}
          </ol>

          <p className="sim-scale">Times are compressed: {WAIT} seconds of silence stand in for the months an owner would choose.</p>

          <Flights sim={sim} stage={stage} anchors={anchors} />
        </section>

        <aside className="sim-panel" aria-label="Controls">
          <div className="sim-card sim-playback">
            <div className="sim-seg" role="group" aria-label="Speed">
              <SegThumb />
              {SPEEDS.map((value) => (
                <button key={value} type="button" aria-pressed={speed === value} onClick={() => setSpeed(value)}>{value}×</button>
              ))}
            </div>
            <Button type="button" variant="secondary" icon={paused ? <Play /> : <Pause />} onClick={() => setPaused(!paused)}>{paused ? 'Resume' : 'Pause'}</Button>
            <Button type="button" variant="ghost" icon={<RotateCcw />} onClick={restart}>Restart</Button>
          </div>

          <div className="sim-card">
            <h2>You, the owner</h2>
            <Swap as="p" k={sim.status} className="sim-hint">
              {sim.status === 'active' ? 'Sending WETH or USDC counts as a sign of life; Reactive carries it to Base. Plain ETH doesn’t count.'
                : reviewing ? 'The payout countdown has started. Check in, or send WETH or USDC, before it ends to stop it.'
                  : sim.status === 'paying' ? 'The countdown has ended. Nothing can stop the payout now.'
                    : 'Your plan has paid out. Restart to try another path.'}
            </Swap>
            <div className="sim-actions">
              <Button type="button" icon={<Send />} disabled={!can({ kind: 'transfer', chain: 'unichain' })} onClick={() => perform({ kind: 'transfer', chain: 'unichain' })}>
                Send USDC on Unichain
              </Button>
              <Button type="button" variant="secondary" icon={<Send />} disabled={!can({ kind: 'transfer', chain: 'base' })} onClick={() => perform({ kind: 'transfer', chain: 'base' })}>
                Send WETH on Base
              </Button>
              <Button type="button" variant={reviewing ? 'primary' : 'secondary'} className={reviewing ? 'sim-veto' : undefined} icon={reviewing ? <ShieldCheck /> : <Hand />}
                disabled={!can({ kind: 'checkIn' })} onClick={() => perform({ kind: 'checkIn' })}>
                <Swap k={reviewing}>{reviewing ? 'Stop claim' : 'Check in on Base'}</Swap>
              </Button>
              <Button type="button" variant="ghost" icon={<CircleSlash />} disabled={!can({ kind: 'plainEth' })} onClick={() => perform({ kind: 'plainEth' })}
                title="A common mistake: plain ETH emits no event, so it doesn’t count as a sign of life">
                Send plain ETH (doesn’t count)
              </Button>
            </div>
          </div>

          <div className="sim-card">
            <h2>Trusted contacts</h2>
            <p className="sim-hint">Three people the owner trusts. If two confirm the owner can’t be reached, the payout countdown starts early.</p>
            <ul className="sim-contacts">
              {sim.contacts.map((confirmed, index) => (
                <li key={index}>
                  <button type="button" aria-pressed={confirmed} disabled={!can({ kind: 'confirm', contact: index })} onClick={() => perform({ kind: 'confirm', contact: index })}>
                    <span className="sim-contact-dot" aria-hidden>{confirmed ? <Check size={14} className="pop" /> : <UserCheck size={14} />}</span>
                    <span>Contact {index + 1}</span>
                    <Swap as="small" k={confirmed}>{confirmed ? 'Confirmed' : 'Confirm'}</Swap>
                  </button>
                </li>
              ))}
            </ul>
            <p className="sim-quorum num"><Swap k={contactsConfirmed}>{contactsConfirmed}</Swap> of 2</p>
          </div>
        </aside>

        <section className="sim-card sim-log" aria-labelledby="sim-log">
          <div className="sim-log-head">
            <h2 id="sim-log">Event log</h2>
            <span className="sim-hint">Proof opens the real transaction for that step, from our testnet run.</span>
          </div>
          <ol>
            {sim.log.map((entry) => (
              <li key={entry.id} className="sim-entry">
                <ChainBadge chain={entry.chain} size="sm" />
                <div>
                  <p className="sim-entry-note">{entry.note}</p>
                  <p className="sim-entry-meta"><code>{entry.event}</code><span className="sim-entry-chain">{networks[entry.chain].label}</span></p>
                </div>
                <span className="num sim-entry-time">{clock(entry.at)}</span>
                {entry.proof
                  ? <a className="sim-entry-proof" href={transactionUrl(entry.proof.chain, entry.proof.hash)} target="_blank" rel="noreferrer"
                    title={`Open the real ${networks[entry.proof.chain].label} transaction for this step`}>Proof <ArrowUpRight size={13} aria-hidden /></a>
                  : <span className="sim-entry-proof" />}
              </li>
            ))}
          </ol>
        </section>
      </div>

      <section className="pn-card ds-evidence" aria-labelledby="ds-evidence">
        <div className="pn-card-head">
          <h2 id="ds-evidence">Proof from a real testnet run</h2>
          {!demoDefault && <ButtonLink to={planPath(recordedPlan)} variant="secondary">Open recorded plan</ButtonLink>}
        </div>
        <p className="pn-note">
          Every step above really happened on the test networks. Each loop below shows the three transactions behind it: the
          event, Reactive’s reaction on Lasna, and the callback, each linked to its block explorer.
        </p>
        <ol className="pn-loop-list">
          {Object.values(recordedLoops).map((trace) => <li className="pn-loop" key={trace.id}><LoopSequence trace={trace} /></li>)}
        </ol>
      </section>
      <div className="pn-actions ds-links">
        <ButtonLink to="/plan/demo" variant="secondary">Explore an example plan</ButtonLink>
        <ButtonLink to="/new" variant="ghost">Create a plan</ButtonLink>
      </div>
    </div>
  );
}

function ChainNode({ chain, title, anchorRef, children }: { chain: Network; title: string; anchorRef: (element: HTMLElement | null) => void; children: ReactNode }) {
  return (
    <div className="sim-node" data-chain={chain}>
      <span className="sim-node-mark" ref={anchorRef}><ChainBadge chain={chain} size="lg" /></span>
      <p className="sim-node-chain">{networks[chain].label}</p>
      <p className="sim-node-title">{title}</p>
      <div className="sim-node-body">{children}</div>
    </div>
  );
}

function Vault({ label, amount, paid, dim, refFn }: { label: string; amount: number; paid: boolean; dim?: boolean; refFn: (element: HTMLElement | null) => void }) {
  return (
    <div className="sim-vault" ref={refFn} data-paid={paid} data-dim={dim}>
      <span>{label}</span>
      {paid ? <Swap as="strong" k="paid">Paid out</Swap> : <strong className="num"><Tween value={amount} format={ethLabel} /></strong>}
    </div>
  );
}

const R = 52;
const C = 2 * Math.PI * R;

function PlanRing({ sim }: { sim: Sim }) {
  const end = reviewEnd(sim);
  const reviewing = sim.status === 'review' && end !== null;
  const left = reviewing ? end - sim.now : deadline(sim) - sim.now;
  const done = sim.status === 'paying' || sim.status === 'paid';
  const fraction = done ? 1 : Math.max(0, Math.min(1, left / (reviewing ? REVIEW : WAIT)));
  const tone = done ? 'done' : reviewing ? 'review' : left <= 0 ? 'due' : 'active';
  return (
    <div className="sim-ring" data-tone={tone} role="img"
      aria-label={done ? 'Payout' : left > 0 ? `${Math.ceil(left)} seconds left ${reviewing ? 'to stop the payout' : 'of the waiting time'}` : 'Waiting for Reactive'}>
      <svg viewBox="0 0 120 120" aria-hidden>
        <circle className="sim-ring-track" cx="60" cy="60" r={R} />
        <circle className="sim-ring-arc" cx="60" cy="60" r={R} strokeDasharray={`${C} ${C}`} strokeDashoffset={C * (1 - fraction)} transform="rotate(-90 60 60)" />
      </svg>
      <div className="sim-ring-centre swap" key={done ? 'done' : left > 0 ? (reviewing ? 'review' : 'wait') : 'due'} aria-hidden>
        {done ? <><span className="sim-ring-check pop"><Check size={20} /></span><Swap k={sim.status}>{sim.status === 'paid' ? 'Paid' : 'Paying'}</Swap></>
          : left > 0 ? <><strong className="num"><Swap k={Math.ceil(left)} className="sim-tick">{Math.ceil(left)}</Swap><small>s</small></strong><span>{reviewing ? 'to stop it' : 'wait left'}</span></>
            : <><strong className="sim-ring-due">Due</strong><span>next check</span></>}
      </div>
    </div>
  );
}

function CronRadar({ sim }: { sim: Sim }) {
  const next = Math.max(0, sim.cron.next - sim.now);
  const recent = sim.now - sim.cron.lastAt < 1.2;
  return (
    <div className="sim-cron" data-hot={recent && sim.cron.lastNote !== 'Nothing due'}>
      <div className="sim-radar" aria-hidden>
        <span key={sim.cron.count} className="sim-radar-pulse" />
        <span className="sim-radar-core" />
      </div>
      <p className="num" title="Reactive’s scheduled check (a cron event), every few seconds here"><Swap k={sim.status === 'paid' ? 'idle' : sim.cron.count}>{sim.status === 'paid' ? 'Idle' : `Check #${sim.cron.count}`}</Swap></p>
      <p className="sim-cron-note">
        <Swap k={sim.status === 'paid' ? 'idle' : recent && sim.cron.lastNote ? `note-${sim.cron.count}` : 'next'}>
          {sim.status === 'paid' ? 'Nothing left to watch' : recent && sim.cron.lastNote ? sim.cron.lastNote : `Next check in ${next.toFixed(0)} s`}
        </Swap>
      </p>
    </div>
  );
}

function centre(element: HTMLElement | undefined, origin: DOMRect) {
  if (!element) return null;
  const rect = element.getBoundingClientRect();
  return { x: rect.left - origin.left + rect.width / 2, y: rect.top - origin.top + rect.height / 2 };
}

function Flights({ sim, stage, anchors }: { sim: Sim; stage: HTMLElement | null; anchors: Map<Anchor, HTMLElement> }) {
  const host = stage;
  if (!host) return null;
  const origin = host.getBoundingClientRect();
  return (
    <div className="sim-flights" aria-hidden>
      {sim.flights.map((flight) => {
        const from = centre(anchors.get(flight.from), origin);
        const to = centre(anchors.get(flight.to), origin);
        if (!from || !to) return null;
        const raw = Math.max(0, Math.min(1, (sim.now - flight.start) / flight.duration));
        const t = raw < 0.5 ? 2 * raw * raw : 1 - (-2 * raw + 2) ** 2 / 2;
        const lift = flight.tone === 'coin' ? -Math.min(90, Math.abs(to.x - from.x) * 0.35 + 30) : 0;
        const x = from.x + (to.x - from.x) * t;
        const y = from.y + (to.y - from.y) * t + lift * 4 * t * (1 - t);
        const color = flight.tone === 'coin' && flight.heir !== undefined ? heirColor(flight.heir) : TONE[flight.tone];
        const fade = raw > 0.9 ? (1 - raw) * 10 : raw < 0.08 ? raw / 0.08 : 1;
        return (
          <div key={flight.id} className={`sim-flight sim-flight--${flight.tone}`} style={{ transform: `translate(${x}px, ${y}px)`, opacity: fade, '--tone': color } as CSSProperties}>
            <span className="sim-flight-dot" />
            {flight.label && <span className="sim-flight-label">{flight.label}</span>}
          </div>
        );
      })}
    </div>
  );
}
