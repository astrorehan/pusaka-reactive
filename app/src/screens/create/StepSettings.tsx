import { Button } from '../../components/Button';
import { satelliteFactory } from '../../lib/pusaka/chains';
import { proofOfLifeNote } from '../../lib/pusaka/loops';
import { Field } from './Field';
import { Toggle } from './Bits';
import { demoTiming, type Draft, type TimeUnit, type Vis } from './model';

interface Props {
  draft: Draft;
  update(fn: (draft: Draft) => Draft): void;
  vis: Vis;
  demo: boolean;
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

export function StepSettings({ draft, update, vis, demo }: Props) {
  return (
    <>
      <section className="pw-card" aria-labelledby="timing-title">
        <header className="pw-card-heading">
          <div><h2 id="timing-title" tabIndex={-1}>Plan timing</h2><p>Both periods must be at least 60 seconds.</p></div>
          <Button type="button" variant="secondary" onClick={() => update(demoTiming)}>Use demo preset</Button>
        </header>
        <div className="pw-timing-fields">
          <div>
            <Duration name="wait" label="Waiting time" value={draft.wait} unit={draft.waitUnit} vis={vis}
              setValue={(wait) => update((before) => ({ ...before, wait }))}
              setUnit={(waitUnit) => update((before) => ({ ...before, waitUnit }))} />
            <p className="pw-fine">Inactivity for this long opens a claim. Wallet activity can restart the clock.</p>
          </div>
          <div>
            <Duration name="review" label="Review period" value={draft.review} unit={draft.reviewUnit} vis={vis}
              setValue={(review) => update((before) => ({ ...before, review }))}
              setUnit={(reviewUnit) => update((before) => ({ ...before, reviewUnit }))} />
            <p className="pw-fine">Check in before review ends to stop a claim.</p>
          </div>
        </div>
        <p className="pw-fine">{proofOfLifeNote}</p>
      </section>
      <section className="pw-card" aria-labelledby="contacts-title">
        <header className="pw-card-heading">
          <div><h2 id="contacts-title">Three trusted contacts</h2><p>Any two can open a claim early. Each confirms with their own wallet.</p></div>
        </header>
        {draft.witnesses.map((value, index) => {
          const key = `witness.${index}`;
          return <Field key={key} fkey={key} label={`Contact ${index + 1} EVM address`} value={value} mono placeholder="0x…"
            autoComplete="off" autoCapitalize="off" spellCheck={false} onBlur={() => vis.blur(key)} error={vis.show(key)}
            onValue={(address) => update((before) => ({ ...before, witnesses: before.witnesses.map((old, i) => i === index ? address : old) }))} />;
        })}
      </section>

      <section className="pw-card" aria-labelledby="setup-vaults-title">
        <header className="pw-card-heading">
          <div><h2 id="setup-vaults-title">Vaults</h2><p>Base Sepolia is your home vault.</p></div>
        </header>
        <Toggle label="Link a Unichain Sepolia vault" checked={draft.useSatellite}
          onChange={(useSatellite) => update((before) => ({ ...before, useSatellite }))} />
        {draft.useSatellite && (
          <p className={!demo && !satelliteFactory ? 'cr-field__error' : 'pw-fine'}
            {...(!demo && !satelliteFactory ? { tabIndex: -1, 'data-problem': true, role: 'alert' } : {})}>
            {demo ? 'A demo vault will be linked. You can add simulated funds on the plan page.'
              : satelliteFactory ? 'Your wallet will create the matching vault on Unichain Sepolia before it registers the plan on Base Sepolia.'
                : 'The Unichain vault factory is unavailable in this build.'}
          </p>
        )}
      </section>
    </>
  );
}
