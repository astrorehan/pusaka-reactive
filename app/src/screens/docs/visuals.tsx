// The drawings in the reader. Each has a Markdown stand-in in chapters.ts for Copy Markdown and search, and the
// words they share live there, so the two never disagree. Shapes are HTML and CSS wherever text has to wrap, and the
// article's own width (the dx-article container) switches each drawing between its wide and its narrow layout.
import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { ArrowUpRight, Globe, UserRound, Vault, Wallet } from 'lucide-react';
import { ChainBadge, ChainGlyph, ReactiveMark } from '../../components/ChainMark';
import { CopyButton } from '../../components/CopyButton';
import { shortAddress } from '../../lib/format';
import { addressUrl, networks, transactionUrl } from '../../lib/pusaka/chains';
import { recordedLoops } from '../../lib/pusaka/recordedDemo';
import type { Network } from '../../lib/pusaka/types';
import {
  CLOCK_NOTES, CRON_STEPS, FALLBACKS, HOLDINGS, PLAN_MOVES, PLAN_STATES, SETUP_STEPS,
  type Helper, type PlanMoveId, type PlanState, type VisualId,
} from './chapters';
import {
  CHAIN_SHORT, CONTRACTS, PAYOUT_GAP, PROXIES, RECORDED_BEQUEST, RUN_EVENTS, RUN_LENGTH, RUN_START,
  clock, percent, recordedParts,
} from './evidence';
import { RichText } from './richText';

/** An inline style that also sets custom properties. */
type Vars = CSSProperties & Record<`--${string}`, string | number>;

const BOLT = 'var(--cm-reactive-bolt)';

function Glyph({ chain, size = 16 }: { chain: Network; size?: number }) {
  return <ChainGlyph chain={chain} size={size} boltFill={BOLT} />;
}

function Ext({ href, children, className = '' }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a className={`dx-plain vz-ext ${className}`} href={href} target="_blank" rel="noreferrer">
      {children}<ArrowUpRight aria-hidden />
    </a>
  );
}

// ---------------------------------------------------------------- create a plan

function SetupSteps() {
  return (
    <div className="vz vz-setup">
      <ol className="vz-setup__steps">
        {SETUP_STEPS.map((step, index) => (
          <li key={step.title} className="vz-setup__step">
            <span className="vz-num" aria-hidden>{index + 1}</span>
            <div>
              <h4 className="vz-title">{step.title}</h4>
              <p className="vz-text"><RichText text={step.text} /></p>
            </div>
          </li>
        ))}
      </ol>
      <p className="vz-setup__end"><ChainBadge chain="base" size="sm" /><span>One transaction on Base Sepolia</span></p>
    </div>
  );
}

/**
 * The recorded split as one tall bar: the bequest first, then the faraid shares. Each block prints its share when it
 * fits and the names sit under the blocks. On a phone it becomes a thin bar over a list with every figure.
 */
function Split() {
  const parts = recordedParts();
  const rest = 1 - RECORDED_BEQUEST;
  return (
    <figure className="vz vz-split">
      <div className="vz-split__groups" aria-hidden>
        <span style={{ flexGrow: RECORDED_BEQUEST }}>First</span>
        <span style={{ flexGrow: rest }}>Then faraid splits the rest</span>
      </div>
      <div className="vz-split__bar" role="img" aria-label={`The recorded split: ${parts.map((part) => `${part.label} ${percent(part.share)}`).join(', ')}`}>
        {parts.map((part) => (
          <span
            key={part.label}
            className="vz-split__seg"
            data-len={percent(part.share).length}
            data-tip={`${part.label}: ${percent(part.share)} of the estate`}
            style={{ flexGrow: part.share, background: part.color }}
          >
            <span>{percent(part.share)}</span>
          </span>
        ))}
      </div>
      <ul className="vz-split__key">
        {parts.map((part, index) => (
          <li key={part.label} style={{ flexGrow: part.share }}>
            <span className="vz-dot" style={{ background: part.color }} aria-hidden />
            <span className="vz-split__name">{part.label}{index === 0 && <span className="vz-split__tag">, paid first</span>}</span>
            <span className="vz-split__pct">{percent(part.share)}</span>
          </li>
        ))}
      </ul>
      <figcaption className="vz-cap">
        The recorded plan: a wife, the mother, a son and a daughter, after a {percent(RECORDED_BEQUEST)} bequest. The
        shares come from the same faraid code the setup wizard runs.
      </figcaption>
    </figure>
  );
}

// ---------------------------------------------------------------- proof of life

/** Where things sit on the clock, as fractions of its width. The gap is one twentieth of the waiting time. */
const CLOCK = { first: 0.04, next: 0.33, wait: 0.6 };

function HeartbeatClock() {
  const gap = CLOCK.wait / 20;
  const at = (x: number): Vars => ({ '--x': x });
  const span = (x: number, w: number): Vars => ({ '--x': x, '--w': w });
  return (
    <figure className="vz vz-clock">
      <div className="vz-clock__plot" aria-hidden>
        <div className="vz-clock__lane vz-clock__lane--acts">
          <span className="vz-pin vz-pin--act" style={at(CLOCK.first)}>1</span>
          <span className="vz-pin vz-pin--act" style={at(CLOCK.next)}>3</span>
        </div>
        <div className="vz-clock__lane vz-clock__lane--gap">
          <span className="vz-clock__gap" style={span(CLOCK.first, gap)} />
          <span className="vz-clock__gap" style={span(CLOCK.next, gap)} />
          <span className="vz-pin vz-pin--gap" style={at(CLOCK.first + gap)}>2</span>
        </div>
        <div className="vz-clock__lane vz-clock__lane--old">
          <span className="vz-clock__label" style={at(CLOCK.first)}>Waiting time</span>
          <span className="vz-clock__label vz-clock__label--end" style={at(CLOCK.first + CLOCK.wait)}>old deadline</span>
          <span className="vz-clock__bar" style={span(CLOCK.first, CLOCK.wait)} />
        </div>
        <div className="vz-clock__lane vz-clock__lane--new">
          <span className="vz-clock__label" style={at(CLOCK.next)}>Restarted</span>
          <span className="vz-clock__label vz-clock__label--end vz-clock__label--deadline" style={at(CLOCK.next + CLOCK.wait)}>Deadline</span>
          <span className="vz-clock__bar" style={span(CLOCK.next, CLOCK.wait)} />
          <span className="vz-pin vz-pin--end" style={at(CLOCK.next + CLOCK.wait)}>4</span>
        </div>
        <div className="vz-clock__axis"><span>time</span></div>
      </div>
      <ol className="vz-key" aria-label="What the clock shows">
        {CLOCK_NOTES.map((note, index) => (
          <li key={note}>
            <span className={`vz-pin vz-pin--${['act', 'gap', 'act', 'end'][index]}`} aria-hidden>{index + 1}</span>
            <span><RichText text={note} /></span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

// ---------------------------------------------------------------- claims and review

/** Which way each arrow points: in the narrow layout (one column) and in the wide one (a row of states). */
const MOVE_ARROWS: Record<PlanMoveId, { narrow: 'up' | 'down'; wide: 'up' | 'left' | 'right' }> = {
  opens: { narrow: 'down', wide: 'right' },
  stops: { narrow: 'up', wide: 'left' },
  pays: { narrow: 'down', wide: 'right' },
  closes: { narrow: 'up', wide: 'up' },
};

function StateCard({ state }: { state: PlanState }) {
  const info = PLAN_STATES[state];
  return (
    <div className={`vz-state vz-state--${state}`}>
      <span className="vz-state__dot" aria-hidden />
      <strong>{info.name}</strong>
      <span className="vz-state__sub">{info.sub}</span>
      <code>{info.code}</code>
    </div>
  );
}

function Move({ id }: { id: PlanMoveId }) {
  const move = PLAN_MOVES.find((item) => item.id === id);
  if (!move) return null;
  const arrows = MOVE_ARROWS[id];
  return (
    <div className={`vz-move vz-move--${id}`}>
      <span className="vz-arrow" data-narrow={arrows.narrow} data-wide={arrows.wide} aria-hidden />
      <p className="vz-move__text">
        <span className="sr-only">From {PLAN_STATES[move.from].name} to {PLAN_STATES[move.to].name}: </span>
        <RichText text={move.text} />
      </p>
    </div>
  );
}

function ClaimStates() {
  return (
    <figure className="vz vz-states">
      <div className="vz-states__map">
        <StateCard state="active" />
        <div className="vz-states__moves"><Move id="opens" /><Move id="stops" /></div>
        <StateCard state="claim" />
        <Move id="pays" />
        <StateCard state="paid" />
        <Move id="closes" />
        <StateCard state="closed" />
      </div>
      <figcaption className="vz-cap">Paid out and Closed are final. Every move is checked by the plan on Base.</figcaption>
    </figure>
  );
}

/** Step heights, from the bottom: the line climbs as ticks get more frequent. Bands are equal and not to scale. */
const CRON_LEVELS = [0.82, 0.5, 0.18];

function CronCadence() {
  const third = 100 / 3;
  const path = `M0 ${CRON_LEVELS[0] * 100}H${third}V${CRON_LEVELS[1] * 100}H${2 * third}V${CRON_LEVELS[2] * 100}H100`;
  const said = CRON_STEPS.map((step) => `every ${step.every} with ${step.cron} while the next deadline is ${step.when.toLowerCase()}`).join('; ');
  return (
    <figure className="vz vz-cron">
      <p className="vz-axis-title" aria-hidden>How often Reactive checks</p>
      <div className="vz-cron__plot" role="img" aria-label={`Reactive ticks ${said}.`}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          <path className="vz-cron__grid" d={`M${third} 0V100M${2 * third} 0V100`} />
          <path className="vz-cron__line" d={path} />
        </svg>
        {CRON_STEPS.map((step, index) => (
          <div key={step.cron} className="vz-cron__band" style={{ '--x0': index / 3, '--y': CRON_LEVELS[index] } as Vars}>
            <span className="vz-cron__label"><strong><span className="vz-cron__every">Every </span>~{step.short}</strong><code>{step.cron}</code></span>
          </div>
        ))}
        <span className="vz-cron__end" style={{ '--y': CRON_LEVELS[2] } as Vars} />
      </div>
      <div className="vz-cron__x" aria-hidden>
        <span style={{ '--x': 1 / 3 } as Vars}>8 h left</span>
        <span style={{ '--x': 2 / 3 } as Vars}>20 min left</span>
        <span style={{ '--x': 1 } as Vars}>Deadline</span>
      </div>
      <figcaption className="vz-cap">The time between ticks, as the next deadline gets closer. The three windows are not drawn to scale.</figcaption>
    </figure>
  );
}

// ---------------------------------------------------------------- payouts

function FanVault({ chain, at, call }: { chain: 'base' | 'unichain'; at: number; call: string }) {
  return (
    <div className={`vz-fan__vault vz-fan__vault--${chain}`}>
      <Glyph chain={chain} size={24} />
      <strong>{CHAIN_SHORT[chain]}</strong>
      <span className="vz-fan__time">{clock(at)}</span>
      <code>{call}</code>
    </div>
  );
}

/** Both vaults pay the same people in the same shares: Base first, Unichain a few seconds later. */
function PayoutFanout() {
  const parts = recordedParts();
  const rows = parts.map((_, index) => ((index + 0.5) / parts.length) * 100);
  const lines = (side: 'base' | 'unichain') => (
    <svg className={`vz-fan__lines vz-fan__lines--${side}`} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
      {rows.map((y) => (
        <path key={y} d={side === 'base' ? `M0 50C50 50 50 ${y} 100 ${y}` : `M100 50C50 50 50 ${y} 0 ${y}`} />
      ))}
    </svg>
  );
  const base = recordedLoops.payout.callback;
  const unichain = recordedLoops.satellite.callback;
  return (
    <figure className="vz vz-fan">
      <div className="vz-fan__map">
        <FanVault chain="base" at={base.timestamp - RUN_START} call="finalize()" />
        {lines('base')}
        <ul className="vz-fan__heirs" aria-label="Paid on both chains">
          {parts.map((part) => (
            <li key={part.label}>
              <span className="vz-dot" style={{ background: part.color }} aria-hidden />
              <span className="vz-fan__name">{part.label}</span>
              <span className="vz-fan__pct">{percent(part.share)}</span>
            </li>
          ))}
        </ul>
        {lines('unichain')}
        <FanVault chain="unichain" at={unichain.timestamp - RUN_START} call="payout()" />
      </div>
      <figcaption className="vz-cap">
        The recorded run, in minutes after the plan was registered: Base paid every heir, and {PAYOUT_GAP} seconds later
        Unichain paid the same shares.{' '}
        <span className="vz-cap__links">
          <Ext href={transactionUrl('base', base.hash)}>Base payout</Ext>
          <Ext href={transactionUrl('unichain', unichain.hash)}>Unichain payout</Ext>
        </span>
      </figcaption>
    </figure>
  );
}

// ---------------------------------------------------------------- tokens

/** An example pledge: the vault collects the smaller of the approval and the balance. */
const PLEDGE = { approval: 500, balance: 320 };

function PledgeMeter() {
  const collected = Math.min(PLEDGE.approval, PLEDGE.balance);
  const top = Math.max(PLEDGE.approval, PLEDGE.balance);
  const rows: [string, number, boolean][] = [
    ['Approval', PLEDGE.approval, false],
    ['Balance', PLEDGE.balance, false],
    ['Collected', collected, true],
  ];
  return (
    <div className="vz-hold__meter" role="img" aria-label={`For example, an approval of ${PLEDGE.approval} USDC and a balance of ${PLEDGE.balance} USDC: the vault collects ${collected} USDC.`}>
      <p className="vz-axis-title" aria-hidden>For example, in USDC</p>
      {rows.map(([label, value, picked]) => (
        <div key={label} className="vz-hold__row" data-picked={picked || undefined} aria-hidden>
          <span>{label}</span>
          <span className="vz-hold__track"><span style={{ width: `${(value / top) * 100}%` }} /></span>
          <span className="vz-hold__value">{value}</span>
        </div>
      ))}
    </div>
  );
}

/** Deposit and pledge side by side, one row per aspect, so each answer sits level with the other. */
function DepositPledge() {
  const ways = [
    { key: 'deposit', icon: <Vault />, ...HOLDINGS.ways.deposit },
    { key: 'pledge', icon: <Wallet />, ...HOLDINGS.ways.pledge },
  ] as const;
  const last = HOLDINGS.rows.length - 1;
  return (
    <div className="vz vz-hold" style={{ '--rows': HOLDINGS.rows.length + 1 } as Vars}>
      <div className="vz-hold__aspects" aria-hidden>
        <span />
        {HOLDINGS.rows.map((row) => <span key={row.aspect}>{row.aspect}</span>)}
      </div>
      {ways.map((way) => (
        <section key={way.key} className="vz-hold__way" aria-labelledby={`hold-${way.key}`}>
          <div className="vz-hold__head">
            <span className="vz-hold__mark" aria-hidden>{way.icon}</span>
            <h4 id={`hold-${way.key}`} className="vz-title">{way.name}</h4>
            <span className="vz-hold__assets">{way.assets}</span>
          </div>
          {HOLDINGS.rows.map((row, index) => (
            <div key={row.aspect} className="vz-hold__cell">
              <span className="vz-hold__aspect">{row.aspect}</span>
              <p>{row[way.key]}</p>
              {way.key === 'pledge' && index === last && <PledgeMeter />}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- safety

const HELPER_ICON: Record<Helper, ReactNode> = {
  Anyone: <Globe aria-hidden />,
  Owner: <UserRound aria-hidden />,
  'That heir': <UserRound aria-hidden />,
  Reactive: <ReactiveMark size={15} boltFill={BOLT} />,
};

function Fallbacks() {
  return (
    <div className="vz vz-fall">
      <table className="vz-fall__table" aria-label="If something stalls">
        <thead>
          <tr><th scope="col">If this stalls</th><th scope="col">Who</th><th scope="col">Call</th></tr>
        </thead>
        <tbody>
          {FALLBACKS.map((row) => (
            <tr key={row.call}>
              <td className="vz-fall__stall">{row.stall}</td>
              <td data-label="Who"><span className="vz-who">{HELPER_ICON[row.who]}{row.who}</span></td>
              <td data-label="Call">
                <span className="vz-fall__call">
                  <code>{row.call.split('.').map((part, index) => <Fragment key={part}>{index > 0 && <>.<wbr /></>}{part}</Fragment>)}</code>
                  <span className="vz-fall__where">
                    {row.chains.map((chain) => <Glyph key={chain} chain={chain} size={14} />)}
                    {row.chains.length > 1 ? 'Either vault' : CHAIN_SHORT[row.chains[0]]}
                  </span>
                </span>
                {row.button && <span className="vz-fall__note">The <strong>{row.button}</strong> button on the plan page</span>}
                {row.who === 'Reactive' && <span className="vz-fall__note">On a later tick</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------- evidence

function AddressRow({ name, note, chain, address }: { name: string; note: string; chain: Network; address: `0x${string}` }) {
  return (
    <li className="vz-ct__row">
      <span className="vz-ct__name"><strong>{name}</strong><span>{note}</span></span>
      <span className="vz-ct__addr">
        <Ext href={addressUrl(chain, address)}><code>{shortAddress(address, 6, 4)}</code></Ext>
        <CopyButton value={address} label={`Copy the ${name} address`} size="sm" />
      </span>
    </li>
  );
}

function Contracts() {
  return (
    <div className="vz vz-ct">
      {(['base', 'unichain', 'lasna'] as const).map((chain) => (
        <section key={chain} className="vz-ct__group" aria-labelledby={`ct-${chain}`}>
          <h4 id={`ct-${chain}`} className="vz-ct__chain"><Glyph chain={chain} size={18} />{networks[chain].label}</h4>
          <ul>
            {CONTRACTS.filter((contract) => contract.chain === chain).map((contract) => (
              <AddressRow key={contract.name} {...contract} />
            ))}
          </ul>
        </section>
      ))}
      <section className="vz-ct__group" aria-labelledby="ct-proxies">
        <h4 id="ct-proxies" className="vz-ct__chain">Callback proxies</h4>
        <ul>
          {PROXIES.map(({ chain, address }) => (
            <AddressRow key={chain} name={networks[chain].label} note="Delivers Reactive’s callbacks and holds each vault’s fee reserve" chain={chain} address={address} />
          ))}
        </ul>
      </section>
    </div>
  );
}

/** How each of the five moments sits around the run's line when there is room: above or below it, and aligned. */
const RUN_PLACES = [
  { side: 'above', align: 'start' },
  { side: 'below', align: 'start' },
  { side: 'above', align: 'middle' },
  { side: 'below', align: 'end' },
  { side: 'above', align: 'end' },
] as const;

/** The recorded run on one line from 0 to 8:10, with each moment linked to its transaction. */
function RecordedRun() {
  const minutes = Array.from({ length: Math.floor(RUN_LENGTH / 60) + 1 }, (_, minute) => minute);
  return (
    <figure className="vz vz-run">
      <div className="vz-run__plot">
        <div className="vz-run__axis" aria-hidden>
          {minutes.map((minute) => (
            <span key={minute} className="vz-run__tick" style={{ '--x': (minute * 60) / RUN_LENGTH } as Vars}>
              {minute % 2 === 0 && minute * 60 < RUN_EVENTS[3].at - 45 && <span>{minute === 0 ? '0' : `${minute} min`}</span>}
            </span>
          ))}
        </div>
        <ol className="vz-run__events">
          {RUN_EVENTS.map((event, index) => (
            <li
              key={event.loop}
              className="vz-run__event"
              data-side={RUN_PLACES[index].side}
              data-align={RUN_PLACES[index].align}
              style={{ '--x': event.at / RUN_LENGTH, '--chain': `var(--vz-${event.chain})` } as Vars}
            >
              <span className="vz-run__dot" aria-hidden><span>{index + 1}</span></span>
              <a className="dx-plain vz-run__label" href={transactionUrl(event.chain, event.hash)} target="_blank" rel="noreferrer">
                <span className="vz-run__num" aria-hidden>{index + 1}</span>
                <span className="vz-run__title">{event.label}</span>
                <span className="vz-run__meta">
                  <Glyph chain={event.chain} size={13} />
                  <span>{clock(event.at)} · {CHAIN_SHORT[event.chain]}</span>
                  <ArrowUpRight aria-hidden />
                </span>
              </a>
            </li>
          ))}
        </ol>
      </div>
      <figcaption className="vz-cap">
        Minutes after the plan was registered. Each moment opens its transaction in the explorer; the table below lists
        every hop.
      </figcaption>
    </figure>
  );
}

/** Small drawings inside the reader. Each has a Markdown stand-in in chapters.ts for copy and search. */
export function Visual({ id }: { id: VisualId }) {
  switch (id) {
    case 'setup-steps': return <SetupSteps />;
    case 'split': return <Split />;
    case 'heartbeat-clock': return <HeartbeatClock />;
    case 'claim-states': return <ClaimStates />;
    case 'cron-cadence': return <CronCadence />;
    case 'payout-fanout': return <PayoutFanout />;
    case 'deposit-pledge': return <DepositPledge />;
    case 'fallbacks': return <Fallbacks />;
    case 'contracts': return <Contracts />;
    case 'recorded-run': return <RecordedRun />;
  }
}
