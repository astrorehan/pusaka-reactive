// "Every share, worked out exactly.": a read-only preview of the split engine. Pick equal, custom or faraid, add a
// bequest, and see each heir's exact amount from a 12 ETH example, worked out with the same math the create flow
// uses. Nothing here is sent anywhere.
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Minus, Plus, Scale } from 'lucide-react';
import { availableShares, bequestAmount, MAX_BEQUEST_SHARE, WAD } from '../../lib/pusaka/math';
import { faraid, type Family } from '../create/faraid';
import { formatEth, heirColor, sharePercent } from '../../lib/format';
import { SplitWords } from './motion';
import { useInView } from './useInView';
import './capabilities.css';

type Mode = 'equal' | 'custom' | 'faraid';

const ESTATE = 12n * WAD;
const MAX_HEIRS = 12;
const NAMES = ['Aisha', 'Omar', 'Layla', 'Yusuf', 'Mariam', 'Idris', 'Sara', 'Bilal', 'Hana', 'Zaid', 'Nur', 'Adam'];
const CUSTOM = [
  { name: 'Aisha', pct: 50n },
  { name: 'Omar', pct: 30n },
  { name: 'Layla', pct: 20n },
];
const BEQUESTS = [
  { label: 'No bequest', share: 0n },
  { label: '10%', share: WAD / 10n },
  { label: '1/3, the cap', share: MAX_BEQUEST_SHARE },
];
const MODES: { mode: Mode; label: string }[] = [
  { mode: 'equal', label: 'Equal' },
  { mode: 'custom', label: 'Custom' },
  { mode: 'faraid', label: 'Faraid' },
];
const START_FAMILY: Family = { spouse: 'wife', wives: 1, father: true, mother: true, sons: 2, daughters: 1, brothers: 0, sisters: 0 };
const TITLE = 'Every share, worked out exactly.';

interface Row { key: string; name: string; note: string; share: bigint }

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="se-stepper">
      <span className="se-stepper__label">{label}</span>
      <span className="se-stepper__ctl">
        <button type="button" aria-label={`Fewer ${label.toLowerCase()}`} disabled={value <= min} onClick={() => onChange(value - 1)}><Minus aria-hidden /></button>
        <span className="num" aria-live="polite">{value}</span>
        <button type="button" aria-label={`More ${label.toLowerCase()}`} disabled={value >= max} onClick={() => onChange(value + 1)}><Plus aria-hidden /></button>
      </span>
    </div>
  );
}

function Toggle({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" className="se-chip" aria-pressed={pressed} onClick={onClick}>{children}</button>;
}

export function SplitEngine() {
  const [ref, seen] = useInView<HTMLElement>(0.08);
  const [mode, setMode] = useState<Mode>('faraid');
  const [count, setCount] = useState(7);
  const [family, setFamily] = useState<Family>(START_FAMILY);
  const [bequest, setBequest] = useState(0n);
  const set = (patch: Partial<Family>) => setFamily((f) => ({ ...f, ...patch }));

  const result = useMemo(() => {
    let rows: Row[] = [];
    let error = '';
    let excluded: string[] = [];
    if (mode === 'equal') {
      rows = NAMES.slice(0, count).map((name, i) => ({ key: name, name, note: `Heir ${i + 1}`, share: 1n }));
    } else if (mode === 'custom') {
      rows = CUSTOM.map(({ name, pct }) => ({ key: name, name, note: `${pct}% of what heirs receive`, share: (pct * WAD) / 100n }));
    } else {
      const r = faraid(family);
      if (r.ok) {
        rows = r.heirs.map((h) => ({ key: h.key, name: h.label, note: h.reason, share: h.share }));
        excluded = r.excluded.map((x) => `${x.label}: ${x.reason}`);
      } else error = r.message;
    }
    const amounts = availableShares(ESTATE, rows, bequest);
    const total = rows.reduce((s, r) => s + r.share, 0n);
    const inherited = ESTATE - bequestAmount(ESTATE, bequest);
    const last = rows.length - 1;
    // The last heir takes whatever whole-unit rounding leaves, so nothing is stranded.
    const dust = last >= 0 && total > 0n ? amounts[last] - (inherited * rows[last].share) / total : 0n;
    return { rows, amounts, error, excluded, dust };
  }, [mode, count, family, bequest]);

  const bequestWei = bequestAmount(ESTATE, bequest);
  const segments = [
    ...(bequestWei > 0n ? [{ key: 'bequest', amount: bequestWei, color: 'var(--gold)' }] : []),
    ...result.amounts.map((amount, i) => ({ key: result.rows[i].key, amount, color: heirColor(i) })),
  ];

  return (
    <section ref={ref} className="lp-section se" aria-labelledby="se-title">
      <header className="lp-head">
        <h2 id="se-title" className="lp-h2" aria-label={TITLE}><SplitWords text={TITLE} seen={seen} /></h2>
        <p className={`lp-sub fade-up${seen ? ' is-seen' : ''}`} style={{ animationDelay: '360ms' }}>
          Choose a split and see what each heir receives from a 12 ETH example. This preview uses the same share math as the
          create flow. Nothing is sent.
        </p>
      </header>

      <div className={`se-card fade-up${seen ? ' is-seen' : ''}`} style={{ animationDelay: '440ms' }}>
        <div className="se-controls">
          <div className="se-group" role="group" aria-label="Split">
            <p className="se-group__label">Split</p>
            <div className="se-chips">
              {MODES.map((m) => <Toggle key={m.mode} pressed={mode === m.mode} onClick={() => setMode(m.mode)}>{m.label}</Toggle>)}
            </div>
          </div>

          {mode === 'equal' && (
            <div className="se-group">
              <Stepper label="Heirs" value={count} min={1} max={MAX_HEIRS} onChange={setCount} />
              <p className="se-hint">A plan can name up to {MAX_HEIRS} heirs.</p>
            </div>
          )}
          {mode === 'custom' && (
            <div className="se-group">
              <p className="se-hint">Custom shares are fixed proportions that add up to 100%. Here: 50%, 30% and 20%.</p>
            </div>
          )}
          {mode === 'faraid' && (
            <div className="se-group" role="group" aria-label="Family">
              <p className="se-group__label">Family</p>
              <div className="se-chips">
                <Toggle pressed={family.spouse === 'none'} onClick={() => set({ spouse: 'none' })}>No spouse</Toggle>
                <Toggle pressed={family.spouse === 'husband'} onClick={() => set({ spouse: 'husband' })}>Husband</Toggle>
                <Toggle pressed={family.spouse === 'wife'} onClick={() => set({ spouse: 'wife' })}>Wife</Toggle>
              </div>
              <div className="se-chips">
                <Toggle pressed={family.father} onClick={() => set({ father: !family.father })}>Father</Toggle>
                <Toggle pressed={family.mother} onClick={() => set({ mother: !family.mother })}>Mother</Toggle>
              </div>
              <Stepper label="Sons" value={family.sons} min={0} max={3} onChange={(sons) => set({ sons })} />
              <Stepper label="Daughters" value={family.daughters} min={0} max={3} onChange={(daughters) => set({ daughters })} />
              <p className="se-hint">Covers husband, wife, son, daughter, father and mother. The app turns brothers and sisters into fixed custom shares.</p>
            </div>
          )}

          <div className="se-group" role="group" aria-label="Bequest">
            <p className="se-group__label">Bequest to anyone, paid first</p>
            <div className="se-chips">
              {BEQUESTS.map((b) => <Toggle key={b.label} pressed={bequest === b.share} onClick={() => setBequest(b.share)}>{b.label}</Toggle>)}
            </div>
          </div>
        </div>

        <div className="se-result" aria-live="polite">
          <div className="se-bar" aria-hidden>
            {segments.map((s) => (
              <span key={s.key} style={{ flexGrow: Number((s.amount * 10_000n) / ESTATE), background: s.color }} />
            ))}
          </div>
          {result.error ? (
            <p className="se-error">{result.error}</p>
          ) : (
            <ul className="se-rows">
              {bequestWei > 0n && (
                <li className="se-row" style={{ '--c': 'var(--gold)' } as CSSProperties}>
                  <span className="se-row__dot" aria-hidden />
                  <span className="se-row__who"><b>Bequest</b><span>Paid before the heirs, at most one third</span></span>
                  <span className="se-row__amt"><b className="num">{formatEth(bequestWei)}</b><span className="num">{sharePercent(bequestWei, ESTATE)}%</span></span>
                </li>
              )}
              {result.rows.map((r, i) => (
                <li key={r.key} className="se-row" style={{ '--c': heirColor(i) } as CSSProperties}>
                  <span className="se-row__dot" aria-hidden />
                  <span className="se-row__who">
                    <b>{r.name}</b>
                    <span>{r.note}{i === result.rows.length - 1 && result.dust > 0n ? ` · includes ${result.dust} wei of rounding` : ''}</span>
                  </span>
                  <span className="se-row__amt"><b className="num">{formatEth(result.amounts[i])}</b><span className="num">{sharePercent(result.amounts[i], ESTATE)}%</span></span>
                </li>
              ))}
            </ul>
          )}
          {result.excluded.length > 0 && <p className="se-hint">Not paid: {result.excluded.join('; ')}.</p>}
        </div>
      </div>

      <div className={`se-facts fade-up${seen ? ' is-seen' : ''}`} style={{ animationDelay: '520ms' }}>
        <ul className="se-rules">
          <li>Up to 12 heirs in one plan.</li>
          <li>A bequest to anyone is capped at one third and paid first.</li>
          <li>Each heir must get at least 0.01% of the estate.</li>
          <li>Shares are stored as exact fractions. Rounding leftovers go to the last heir.</li>
        </ul>
        <div className="se-commit">
          <Scale aria-hidden />
          <p>
            <b>One split on both chains.</b> The split is committed as a single <code>distributionHash</code>. The Base plan
            and the Unichain vault carry the same hash, so the Unichain payout has to match Base.
          </p>
        </div>
      </div>
    </section>
  );
}
