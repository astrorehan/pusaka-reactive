import { Button } from '../../components/Button';
import { HelpLink } from '../../components/HelpLink';
import { ProofOfLife } from '../../components/ProofOfLife';
import { Field } from './Field';
import { Notice, Toggle } from './Bits';
import { demoTiming, exampleParts, periodText, resolve, type Draft, type TimeUnit, type Vis } from './model';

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
  const example = exampleParts(draft, resolve(draft));
  return (
    <>
      <section className="pw-card" aria-labelledby="timing-title">
        <header className="pw-card-heading">
          <div>
            <h2 id="timing-title" tabIndex={-1}>Plan timing</h2>
            <p>How long the plan waits for a sign of life, and how long you get to cancel once the payout countdown starts. Many people choose 6 to 12 months, then 1 to 4 weeks.</p>
          </div>
          {demo && <Button type="button" variant="secondary" onClick={() => update(demoTiming)}
            title="Sets a 2-minute wait and a 1-minute review, to watch a whole payout on the test network">Quick test timing</Button>}
        </header>
        <div className="pw-timing-fields">
          <div>
            <Duration name="wait" label="Waiting time" value={draft.wait} unit={draft.waitUnit} vis={vis}
              setValue={(wait) => update((before) => ({ ...before, wait }))}
              setUnit={(waitUnit) => update((before) => ({ ...before, waitUnit }))} />
            <p className="pw-fine">With no sign of life for this long, the payout countdown starts (a claim opens).</p>
          </div>
          <div>
            <Duration name="review" label="Review period" value={draft.review} unit={draft.reviewUnit} vis={vis}
              setValue={(review) => update((before) => ({ ...before, review }))}
              setUnit={(reviewUnit) => update((before) => ({ ...before, reviewUnit }))} />
            <p className="pw-fine">Your last chance to cancel: check in before it ends to stop the claim.</p>
          </div>
        </div>
        {!demo && example.quickTiming && (
          <Notice title="Quick test timing">
            The payout countdown can start after just {periodText(draft.wait, draft.waitUnit)} without a sign of life. Use this only
            to watch a whole payout on the test network.
          </Notice>
        )}
        <ProofOfLife tech />
      </section>
      <section className="pw-card" aria-labelledby="contacts-title">
        <header className="pw-card-heading">
          <div>
            <h2 id="contacts-title">Three trusted contacts</h2>
            <p>People you trust, such as family or a lawyer. If two of them confirm you have died, the payout countdown starts early; you can still cancel it. Each one confirms from their own wallet, so you need their wallet addresses.</p>
          </div>
        </header>
        {!demo && example.contacts && (
          <Notice tone="danger" title="These are example contacts">
            Nobody owns these addresses, so nobody could ever confirm. Replace them with real wallet addresses before you fund a real plan.
          </Notice>
        )}
        {draft.witnesses.map((value, index) => {
          const key = `witness.${index}`;
          return <Field key={key} fkey={key} label={`Contact ${index + 1} wallet address`} value={value} mono placeholder="0x…"
            autoComplete="off" autoCapitalize="off" spellCheck={false} onBlur={() => vis.blur(key)} error={vis.show(key)}
            onValue={(address) => update((before) => ({ ...before, witnesses: before.witnesses.map((old, i) => i === index ? address : old) }))} />;
        })}
        <HelpLink topic="address" newTab>What’s a wallet address?</HelpLink>
      </section>

      <section className="pw-card" aria-labelledby="setup-vaults-title">
        <header className="pw-card-heading">
          <div>
            <h2 id="setup-vaults-title">Vaults</h2>
            <p>A vault is the plan’s safe for ETH. Your home vault is on Base Sepolia.</p>
          </div>
        </header>
        <Toggle label="Link a Unichain Sepolia vault" checked={draft.useSatellite}
          sub="A second safe on Unichain with the same split. Leave it on if you’re not sure."
          onChange={(useSatellite) => update((before) => ({ ...before, useSatellite }))} />
        {draft.useSatellite && (
          <p className="pw-fine">
            {demo ? 'A demo vault will be linked. You can add simulated funds on the plan page.'
              : 'You approve once, on Base Sepolia. That fixes the Unichain vault’s address, and Reactive then creates the vault there with the same split, so you can fund it right away.'}
          </p>
        )}
      </section>
    </>
  );
}
