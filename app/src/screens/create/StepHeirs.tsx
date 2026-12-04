import type { CSSProperties } from 'react';
import { Check, ClipboardPaste, Plus, Scale, SlidersHorizontal, Trash2, Users } from 'lucide-react';
import { Button } from '../../components/Button';
import { HelpLink } from '../../components/HelpLink';
import { SegThumb } from '../../components/Motion';
import type { SplitMode } from '../../lib/pusaka/types';
import { FARAID_MAX_HEIRS, type Family } from './faraid';
import { Field } from './Field';
import { Notice, Stepper, Toggle } from './Bits';
import { equalPercents, exampleParts, fillExample, formatHundredths, MAX_HEIRS, newHeir, resolve, SPLIT_LABELS, type Draft, type Resolved, type Vis } from './model';

interface Props {
  draft: Draft;
  update(fn: (d: Draft) => Draft): void;
  resolved: Resolved;
  vis: Vis;
  demo: boolean;
}

const MODES = [
  { id: 'equal', about: 'Every heir gets the same share.', icon: Users },
  { id: 'custom', about: 'Set how much each heir receives.', icon: SlidersHorizontal },
  { id: 'faraid', about: 'Calculate shares using Islamic inheritance rules.', icon: Scale },
] as const;

const canPaste = typeof navigator !== 'undefined' && !!navigator.clipboard?.readText;

export function StepHeirs({ draft, update, resolved, vis, demo }: Props) {
  const { mode } = draft;
  const fr = resolved.faraid;
  const example = !demo && exampleParts(draft, resolved).heirs;

  function setMode(m: SplitMode) {
    if (mode === m) return;
    update((d) => {
      if (m === 'custom') {
        const sum = d.heirs.reduce((s, h) => s + (Number(h.percent) || 0), 0);
        if (Math.abs(sum - 100) > 0.001 || d.heirs.some((h) => !h.percent.trim())) {
          const p = equalPercents(d.heirs.length);
          return { ...d, mode: m, heirs: d.heirs.map((h, i) => ({ ...h, percent: p[i] })) };
        }
      }
      return { ...d, mode: m };
    });
  }

  function setHeir(id: string, field: 'name' | 'address' | 'percent', value: string) {
    update((d) => {
      if (d.mode === 'faraid') {
        const c = d.contacts[id] ?? { name: '', address: '' };
        return { ...d, contacts: { ...d.contacts, [id]: { ...c, [field]: value } } };
      }
      return { ...d, heirs: d.heirs.map((h) => (h.id === id ? { ...h, [field]: value } : h)) };
    });
  }

  /** Custom % still at the equal split (untouched)? Then adding or removing an heir re-splits equally. */
  const isEqualSplit = (d: Draft) => d.heirs.map((h) => h.percent.trim()).join('|') === equalPercents(d.heirs.length).join('|');

  function addHeir() {
    update((d) => {
      const heirs = [...d.heirs, newHeir()];
      if (d.mode !== 'custom') return { ...d, heirs };
      if (isEqualSplit(d)) { const p = equalPercents(heirs.length); return { ...d, heirs: heirs.map((h, i) => ({ ...h, percent: p[i] })) }; }
      const sum = resolve(d).customSum ?? 0n;
      if (sum < 10000n) heirs[heirs.length - 1].percent = formatHundredths(10000n - sum);
      return { ...d, heirs };
    });
  }

  function removeHeir(id: string) {
    update((d) => {
      const heirs = d.heirs.filter((h) => h.id !== id);
      if (d.mode === 'custom' && isEqualSplit(d)) { const p = equalPercents(heirs.length); return { ...d, heirs: heirs.map((h, i) => ({ ...h, percent: p[i] })) }; }
      return { ...d, heirs };
    });
  }

  function setFamily(patch: Partial<Family>) {
    update((d) => ({ ...d, family: { ...d.family, ...patch } }));
  }

  async function paste(id: string) {
    try {
      const t = (await navigator.clipboard.readText()).trim();
      if (t) { setHeir(id, 'address', t); vis.blur(`${id}.address`); }
    } catch { /* permission refused: the field still takes a normal paste */ }
  }

  const totalError = vis.show('total');
  const fam = draft.family;

  return (
    <>
      <section className="pw-card" aria-labelledby="split-title">
        <header className="pw-card-heading">
          <div><h2 id="split-title" tabIndex={-1}>Who should inherit?</h2><p>Choose how to divide the estate among your heirs.</p></div>
        </header>
        <div className="pw-split-options" role="group" aria-label="Share calculation">
          {MODES.map(({ id, about, icon: Icon }) => (
            <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)}>
              <span className="pw-split-top">
                <span className="pw-symbol"><Icon size={18} aria-hidden /></span>
                {mode === id && <Check size={16} className="pop" aria-hidden />}
              </span>
              <strong>{SPLIT_LABELS[id]}</strong>
              <span className="pw-fine">{about}</span>
            </button>
          ))}
        </div>
        <div className="pw-setup-links">
          <p className="pw-fine">Worried about losing this wallet instead? Make your own backup wallet the only heir.</p>
          <HelpLink topic="lost-wallet" newTab>How a backup plan works</HelpLink>
        </div>
      </section>

      {mode === 'faraid' && (
        <section className="pw-card rise" aria-labelledby="family-title">
          <header className="pw-card-heading">
            <div>
              <h2 id="family-title">Family members</h2>
              <p>Count the people living today who would inherit from you.</p>
            </div>
          </header>
          <div className="cr-rows">
            <div className="cr-row">
              <span className="cr-row__text"><span className="cr-row__label" id="fam-spouse">Husband or wife</span></span>
              <div className="cr-seg" role="radiogroup" aria-labelledby="fam-spouse">
                <SegThumb />
                {(['none', 'husband', 'wife'] as const).map((s) => (
                  <button key={s} type="button" role="radio" aria-checked={fam.spouse === s} onClick={() => setFamily({ spouse: s })}>
                    {s === 'none' ? 'None' : s === 'husband' ? 'Husband' : 'Wife'}
                  </button>
                ))}
              </div>
            </div>
            {fam.spouse === 'wife' && <div className="rise"><Stepper id="fam-wives" label="Wives" one="wife" value={fam.wives} min={1} max={4} onValue={(n) => setFamily({ wives: n })} /></div>}
            <Toggle label="Father" checked={fam.father} onChange={(v) => setFamily({ father: v })} />
            <Toggle label="Mother" checked={fam.mother} onChange={(v) => setFamily({ mother: v })} />
            <Stepper id="fam-sons" label="Sons" one="son" value={fam.sons} max={FARAID_MAX_HEIRS} onValue={(n) => setFamily({ sons: n })} />
            <Stepper id="fam-daughters" label="Daughters" one="daughter" value={fam.daughters} max={FARAID_MAX_HEIRS} onValue={(n) => setFamily({ daughters: n })} />
            <Stepper id="fam-brothers" label="Brothers" one="brother" sub="Same mother and father" value={fam.brothers} max={FARAID_MAX_HEIRS} onValue={(n) => setFamily({ brothers: n })} />
            <Stepper id="fam-sisters" label="Sisters" one="sister" sub="Same mother and father" value={fam.sisters} max={FARAID_MAX_HEIRS} onValue={(n) => setFamily({ sisters: n })} />
          </div>
          <p className="pw-fine">
            The template covers spouses, parents, children and full siblings. For other relatives, consult a scholar and enter the result under Custom shares.
          </p>
        </section>
      )}

      {mode === 'faraid' && fr && !fr.ok && fr.kind !== 'empty' && (
        <div tabIndex={-1} data-problem role="alert"><Notice tone="danger"
          title={fr.kind === 'too-many' ? 'Too many heirs for one plan' : 'This family is outside what Pusaka can work out'}
          action={<Button type="button" variant="secondary" onClick={() => setMode('custom')}>Use custom shares</Button>}
        >
          {fr.message}
        </Notice></div>
      )}

      {mode === 'faraid' && fr?.ok && (fr.adjustment !== 'none' || fr.excluded.length > 0) && (
        <Notice title="How the shares were worked out">
          {fr.adjustment === 'awl' && <p>The fixed shares exceed the total, so each one is reduced proportionally (awl).</p>}
          {fr.adjustment === 'radd' && <p>The remaining amount goes back in proportion to the eligible heirs (radd).</p>}
          {fr.excluded.map((x) => <p key={x.label}>{x.label} {x.label.endsWith('s') ? "don't" : "doesn't"} inherit here: {x.reason}.</p>)}
        </Notice>
      )}

      {mode === 'faraid' && resolved.heirs.length === 0 && (
        <div className="pw-setup-example">
          <p className="pw-fine">New to faraid? Start from an example family and change it to match yours.</p>
          <Button type="button" variant="secondary" onClick={() => update(fillExample)}>{demo ? 'Fill with an example family' : 'Fill test example'}</Button>
        </div>
      )}

      {resolved.heirs.length > 0 && (
        <section className="pw-card rise" aria-labelledby="heir-details-title">
          <header className="pw-card-heading">
            <div>
              <h2 id="heir-details-title">Heir details</h2>
              <p>Paste each heir’s wallet address: 0x followed by 40 letters and numbers, the same on Base and Unichain. Names are optional and stay in this browser.</p>
              <HelpLink topic="address" newTab>What’s a wallet address?</HelpLink>
            </div>
            <Button type="button" variant="secondary" onClick={() => update(fillExample)}
              title={demo ? undefined : 'Example heirs, contacts and funding, with a 2-minute wait and a 1-minute review'}>
              {demo ? 'Fill with example heirs' : 'Fill test example'}
            </Button>
          </header>
          {example && (
            <Notice tone="danger" title="These are example addresses">
              Nobody owns them, so anything paid to them is lost for good. Replace them with your heirs’ real wallet
              addresses before you fund a real plan. For a quick look without any risk, use the demo setup instead.
            </Notice>
          )}
          <div className="pw-heir-fields">
            {resolved.heirs.map((heir, index) => {
              const addressKey = `${heir.id}.address`;
              const shareKey = `${heir.id}.percent`;
              const percent = draft.heirs.find(({ id }) => id === heir.id)?.percent;
              const removable = mode !== 'faraid' && draft.heirs.length > 1;
              return (
                <fieldset key={heir.id} className="rise" style={{ '--i': Math.min(index, 6) } as CSSProperties}>
                  <legend>{heir.label}</legend>
                  {heir.reason && <p className="pw-fine pw-heir-reason">{heir.reason}</p>}
                  <div className={`pw-heir-input${mode === 'custom' ? ' pw-heir-input--custom' : ''}${removable ? ' pw-heir-input--removable' : ''}`}>
                    <Field fkey={`${heir.id}.name`} label="Name" value={heir.name} autoComplete="off" maxLength={50} placeholder="Their name"
                      onValue={(value) => setHeir(heir.id, 'name', value)} />
                    <Field fkey={addressKey} label="Wallet address" value={heir.address} mono placeholder="0x…"
                      autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false}
                      onValue={(value) => setHeir(heir.id, 'address', value)} onBlur={() => vis.blur(addressKey)} error={vis.show(addressKey)}
                      trailing={canPaste && <button type="button" className="pw-icon" onClick={() => void paste(heir.id)} aria-label="Paste address">
                        <ClipboardPaste aria-hidden />
                      </button>} />
                    {mode === 'custom' && <Field fkey={shareKey} label="Share" value={percent ?? ''} suffix="%" inputMode="decimal" placeholder="0"
                      onValue={(value) => setHeir(heir.id, 'percent', value)} onBlur={() => vis.blur(shareKey)} error={vis.show(shareKey)} />}
                    {removable && <button type="button" className="pw-icon pw-remove-heir"
                      onClick={() => removeHeir(heir.id)} aria-label={`Remove ${heir.name.trim() || heir.label}`}>
                      <Trash2 aria-hidden />
                    </button>}
                  </div>
                </fieldset>
              );
            })}
          </div>
          {resolved.customSum !== undefined && (
            totalError ? <div tabIndex={-1} data-problem role="alert"><Notice tone="danger">{totalError}</Notice></div>
              : <p className="pw-fine num" aria-live="polite">Total share {formatHundredths(resolved.customSum)}% of 100%</p>
          )}
          {mode !== 'faraid' && <Button type="button" variant="secondary" className="pw-setup-fit" icon={<Plus />}
            onClick={addHeir} disabled={draft.heirs.length >= MAX_HEIRS}>Add heir</Button>}
          {mode !== 'faraid' && draft.heirs.length >= MAX_HEIRS && <p className="pw-fine">A plan can pay up to {MAX_HEIRS} heirs.</p>}
        </section>
      )}

      {vis.show('family') && !(fr && !fr.ok && fr.kind !== 'empty') && (
        <div tabIndex={-1} data-problem role="alert"><Notice tone="danger">{vis.show('family')}</Notice></div>
      )}
      <BequestFields draft={draft} update={update} vis={vis} />
    </>
  );
}

function BequestFields({ draft, update, vis }: Pick<Props, 'draft' | 'update' | 'vis'>) {
  function change(patch: Partial<NonNullable<Draft['bequest']>>) {
    update((before) => before.bequest ? { ...before, bequest: { ...before.bequest, ...patch } } : before);
  }
  return (
    <section className="pw-card" aria-labelledby="bequest-title">
      <h2 id="bequest-title">Optional bequest</h2>
      <Toggle label="Add a bequest" checked={!!draft.bequest}
        sub="A gift to someone who isn’t an heir, up to one third of each vault. It is paid first; the heirs split the rest."
        onChange={(enabled) => update((before) => ({ ...before, bequest: enabled ? { address: '', percent: '' } : undefined }))} />
      {draft.bequest && (
        <>
          <div className="pw-bequest-fields rise">
            <Field fkey="bequest.address" label="Recipient’s wallet address" value={draft.bequest.address} mono placeholder="0x…"
              onValue={(address) => change({ address })} onBlur={() => vis.blur('bequest.address')} error={vis.show('bequest.address')}
              autoCapitalize="off" autoComplete="off" spellCheck={false} />
            <Field fkey="bequest.percent" label="Share of estate" value={draft.bequest.percent} inputMode="decimal" placeholder="10"
              suffix={draft.bequest.percent.trim() === '1/3' ? undefined : '%'} onValue={(percent) => change({ percent })}
              onBlur={() => vis.blur('bequest.percent')} error={vis.show('bequest.percent')} />
          </div>
          <Button type="button" variant="secondary" className="pw-setup-fit" onClick={() => change({ percent: '1/3' })}>Use one third</Button>
        </>
      )}
    </section>
  );
}
