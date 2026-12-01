import { Button } from '../../components/Button';
import { proofOfLifeNote } from '../../lib/pusaka/loops';
import { Field } from './Field';
import { Toggle } from './Bits';
import { demoTiming, type Draft, type TimeUnit, type Vis } from './model';

interface Props {
  draft: Draft;
  update(fn: (draft: Draft) => Draft): void;
  vis: Vis;
  demo: boolean;
  onContinue(): void;
}

function Duration({ name, label, value, unit, setValue, setUnit, vis }: {
  name: 'wait' | 'review';
  label: string;
  value: string;
  unit: TimeUnit;
  setValue(value: string): void;
  setUnit(unit: TimeUnit): void;
  vis: Vis;
}) {
  return (
    <div className="cr-duration">
      <Field fkey={name} label={label} value={value} onValue={setValue} onBlur={() => vis.blur(name)} error={vis.show(name)} inputMode="numeric" />
      <label className="cr-field">
        <span className="cr-field__label">Unit</span>
        <select aria-label={`${label} unit`} value={unit} onChange={(event) => setUnit(event.target.value as TimeUnit)}>
          <option value="minutes">Minutes</option><option value="hours">Hours</option><option value="days">Days</option>
        </select>
      </label>
    </div>
  );
}

export function StepSettings({ draft, update, vis, demo, onContinue }: Props) {
  return (
    <form className="cr-stack" noValidate onSubmit={(event) => { event.preventDefault(); onContinue(); }}>
      <section className="cr-card cr-stack">
        <div>
          <h2 className="cr-card__title">Three trusted contacts</h2>
          <p className="cr-small muted">Any two can open a claim early. Each contact confirms with their own wallet.</p>
        </div>
        {draft.witnesses.map((value, index) => {
          const key = `witness.${index}`;
          return <Field key={key} fkey={key} label={`Contact ${index + 1} EVM address`} value={value} mono placeholder="0x…"
            autoComplete="off" autoCapitalize="off" spellCheck={false} onBlur={() => vis.blur(key)} error={vis.show(key)}
            onValue={(address) => update((before) => ({ ...before, witnesses: before.witnesses.map((old, i) => i === index ? address : old) }))} />;
        })}
      </section>

      <section className="cr-card cr-stack">
        <div className="cr-settings-head">
          <h2 className="cr-card__title">Plan timing</h2>
          <Button type="button" variant="ghost" onClick={() => update(demoTiming)}>Use demo preset</Button>
        </div>
        <Duration name="wait" label="Waiting time" value={draft.wait} unit={draft.waitUnit} vis={vis}
          setValue={(wait) => update((before) => ({ ...before, wait }))}
          setUnit={(waitUnit) => update((before) => ({ ...before, waitUnit }))} />
        <p className="cr-small muted">Inactivity for this long opens a claim. Wallet activity can restart the clock.</p>
        <Duration name="review" label="Review period" value={draft.review} unit={draft.reviewUnit} vis={vis}
          setValue={(review) => update((before) => ({ ...before, review }))}
          setUnit={(reviewUnit) => update((before) => ({ ...before, reviewUnit }))} />
        <p className="cr-small muted">While a claim is under review, a check-in or watched transfer cancels it.</p>
      </section>

      <section className="cr-card cr-stack">
        <h2 className="cr-card__title">Where your plan holds funds</h2>
        <p>Base Sepolia is your home vault.</p>
        <Toggle label="Link a Unichain Sepolia vault" checked={draft.useSatellite}
          onChange={(useSatellite) => update((before) => ({ ...before, useSatellite }))} />
        {draft.useSatellite && (demo ? (
          <p className="muted cr-small">A demo vault will be linked. You can add simulated funds on the plan page.</p>
        ) : (
          <Field fkey="satellite" label="Unichain Sepolia vault address" value={draft.satellite} mono placeholder="0x…"
            autoComplete="off" autoCapitalize="off" spellCheck={false} onBlur={() => vis.blur('satellite')}
            error={vis.show('satellite')} hint="Use an existing vault with your wallet and the same heir addresses and shares."
            onValue={(satellite) => update((before) => ({ ...before, satellite }))} />
        ))}
      </section>
      <p className="cr-small muted">{proofOfLifeNote}</p>
      <Button type="submit" block size="lg">Continue</Button>
    </form>
  );
}
