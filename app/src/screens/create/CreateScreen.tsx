import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useConnection } from 'wagmi';
import { Button } from '../../components/Button';
import { confirmPlan, submitPlan } from '../../lib/pusaka/adapter';
import { demoDefault, registry } from '../../lib/pusaka/chains';
import { createDemoPlan, demoOwner } from '../../lib/pusaka/demo';
import { planPath } from '../../lib/pusaka/paths';
import { useTransaction } from '../../lib/pusaka/useTransaction';
import { Notice } from './Bits';
import { Progress } from './Progress';
import { StepHeirs } from './StepHeirs';
import { StepSettings } from './StepSettings';
import { StepReview } from './StepReview';
import { fillExample, fundingError, heirErrors, initialDraft, planInput, resolve, settingsErrors, type Step, type Vis } from './model';
import './create.css';

const TITLES = {
  1: ['Choose your heirs', 'Choose how to split the plan and add the addresses that should receive each share.'],
  2: ['Set timing and contacts', 'Pick how long to wait, how long to review a claim, and who you trust to confirm it.'],
  3: ['Review and fund your plan', 'Check your shares and add the initial Base Sepolia deposit.'],
};

export function CreateScreen() {
  const [params] = useSearchParams();
  const demo = demoDefault || params.get('demo') === '1';
  return <CreateWizard key={params.toString()} demo={demo} initialSplit={params.get('split')} />;
}

function CreateWizard({ demo, initialSplit }: { demo: boolean; initialSplit: string | null }) {
  const navigate = useNavigate();
  const { address } = useConnection();
  const owner = demo ? demoOwner : address;
  const tx = useTransaction(demo ? undefined : `pusaka-register:${registry}`);
  const [step, setStep] = useState<Step>(tx.hash ? 3 : 1);
  const [draft, setDraft] = useState(() => initialDraft(initialSplit, demo));
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [attempted, setAttempted] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const headline = useRef<HTMLHeadingElement>(null);

  useEffect(() => { document.title = 'Create a plan · Pusaka'; }, []);

  const resolved = resolve(draft);
  const heirs = heirErrors(resolved, owner);
  const settings = settingsErrors(draft, owner);
  const amountError = fundingError(draft, resolved);
  const stepErrors = step === 1 ? heirs : settings;
  const vis: Vis = {
    blur: (key) => setTouched((old) => ({ ...old, [key]: true })),
    show: (key) => attempted || touched[key] ? stepErrors[key] : undefined,
  };

  function go(next: Step) {
    setStep(next);
    setAttempted(false);
    setTouched({});
    setLocalError(null);
    window.scrollTo({ top: 0 });
    requestAnimationFrame(() => headline.current?.focus({ preventScroll: true }));
  }

  function onContinue() {
    if (Object.keys(stepErrors).length) {
      setAttempted(true);
      requestAnimationFrame(() => {
        const field = document.querySelector<HTMLInputElement>('input[aria-invalid="true"]');
        field?.focus();
      });
      return;
    }
    go(step === 1 ? 2 : 3);
  }

  async function publish() {
    if (!tx.hash && (!owner || Object.keys(heirs).length || Object.keys(settings).length || amountError)) {
      setAttempted(true);
      if (Object.keys(heirs).length) setLocalError('Review your heir addresses and shares before creating the plan.');
      else if (Object.keys(settings).length) setLocalError('Review your contacts, timers, and vault before creating the plan.');
      return;
    }
    setLocalError(null);
    if (demo) {
      void navigate(planPath(createDemoPlan(planInput(draft, resolved))), { replace: true });
      return;
    }
    const address = await tx.run(() => submitPlan(planInput(draft, resolved), owner!), confirmPlan);
    if (address) void navigate(planPath(address), { replace: true });
  }

  return (
    <div className="cr enter">
      <Progress step={step} onStep={go} onBack={step > 1 && !tx.busy && !tx.hash ? () => go(step === 3 ? 2 : 1) : undefined} />
      <header className="cr-head">
        <h1 ref={headline} tabIndex={-1} className="cr-head__title">{TITLES[step][0]}</h1>
        <p className="cr-head__sub">{TITLES[step][1]}</p>
      </header>
      {demo && (
        <div className="cr-demo">
          <p className="cr-small"><strong>Demo mode</strong> · No wallet or test ETH needed.</p>
          {step === 1 && draft.mode !== 'faraid' && <Button type="button" variant="secondary" onClick={() => setDraft(fillExample)}>Fill with example addresses</Button>}
        </div>
      )}
      {!demo && step === 1 && <p className="cr-mode-link cr-small"><Link to="/new?demo=1">Try the wizard in demo mode</Link></p>}
      {step === 1 && <>
        <StepHeirs draft={draft} update={setDraft} resolved={resolved} vis={vis} onContinue={onContinue} />
        {attempted && Object.keys(heirs).length > 0 && <p className="sr-only" role="alert">Check the heir details.</p>}
      </>}
      {step === 2 && <StepSettings draft={draft} update={setDraft} vis={vis} demo={demo} onContinue={onContinue} />}
      {step === 3 && <StepReview draft={draft} resolved={resolved} demo={demo} account={owner} busy={tx.busy} hash={tx.hash}
        error={localError ?? tx.error} fundingError={attempted ? amountError : undefined}
        onAmount={(funding) => { setAttempted(false); setDraft((before) => ({ ...before, funding })); }}
        onEdit={go} onSubmit={() => void publish()} />}
      {step === 2 && attempted && Object.keys(settings).length > 0 && <p className="sr-only" role="alert">Check the plan timing and contacts.</p>}
      {step === 3 && !tx.hash && !demo && <p className="cr-public cr-small muted">Addresses and shares are public on-chain. Names appear only in this review.</p>}
      {step === 3 && !amountError && attempted && !localError && <Notice title="Check the plan details" />}
    </div>
  );
}
