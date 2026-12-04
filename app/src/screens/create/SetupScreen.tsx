import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { Link, useBlocker, useNavigate, useSearchParams } from 'react-router-dom';
import { isAddressEqual, type Address, type Hash } from 'viem';
import { useConnection } from 'wagmi';
import { Button } from '../../components/Button';
import { AutoHeight, Swap } from '../../components/Motion';
import { Sheet } from '../../components/Sheet';
import { WalletButton } from '../../components/WalletButton';
import { confirmPlan, newPlanSalt, recommendedFeeReserve, submitPlan, transactionError } from '../../lib/pusaka/adapter';
import { demoDefault, registry } from '../../lib/pusaka/chains';
import { createDemoPlan, demoOwner } from '../../lib/pusaka/demo';
import { readyPath } from '../../lib/pusaka/paths';
import { useTransaction } from '../../lib/pusaka/useTransaction';
import { LATEST_PLAN_KEY } from '../workspace/currentPlan';
import { Notice } from './Bits';
import { SetupSummary } from './SetupSummary';
import { StepHeirs } from './StepHeirs';
import { StepSettings } from './StepSettings';
import { StepReview } from './StepReview';
import type { PlanRegistration } from './SuccessScreen';
import { fundingError, heirErrors, initialDraft, planInput, resolve, settingsErrors, type Draft, type Step, type Vis } from './model';
import './setup.css';

const STEPS = ['Heirs', 'Safety & timing', 'Review & fund'] as const;
const DRAFT_KEY = `pusaka-create-v2:${registry}`;
type SavedDraft = { draft: Draft; salt: Hash; owner: Address };

function readDraft(): SavedDraft | null {
  try {
    const value = sessionStorage.getItem(DRAFT_KEY);
    return value ? JSON.parse(value) as SavedDraft : null;
  } catch { return null; }
}

function saveDraft(value: SavedDraft | null) {
  try {
    if (value) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(value));
    else sessionStorage.removeItem(DRAFT_KEY);
  } catch { /* The open form can still recover its submission. */ }
}

export function SetupScreen() {
  const [params] = useSearchParams();
  const demo = demoDefault || params.get('demo') === '1';
  return <SetupWizard key={params.toString()} demo={demo} initialSplit={params.get('split')} />;
}

function SetupWizard({ demo, initialSplit }: { demo: boolean; initialSplit: string | null }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { address } = useConnection();
  const owner = demo ? demoOwner : address;
  const [saved] = useState(() => demo ? null : readDraft());
  const [salt, setSalt] = useState(() => saved?.salt ?? newPlanSalt());
  const [submissionOwner, setSubmissionOwner] = useState(saved?.owner);
  const homeTx = useTransaction(demo ? undefined : `pusaka-register:${registry}`);
  const [step, setStep] = useState<Step>(homeTx.hash || saved ? 3 : 1);
  const [dir, setDir] = useState<1 | -1>(1);
  const feeReserve = useQuery({
    queryKey: ['pusaka-fee-reserve', registry],
    queryFn: recommendedFeeReserve,
    enabled: !demo && step === 3,
    staleTime: 60_000,
  });
  const [draft, setDraft] = useState(() => saved?.draft ?? initialDraft(initialSplit, demo));
  const [dirty, setDirty] = useState(false);
  const [running, setRunning] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [attempted, setAttempted] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const publishing = useRef(false);
  const allowNavigation = useRef(false);
  const fields = useRef<HTMLDivElement>(null);
  const errorNotice = useRef<HTMLDivElement>(null);
  const blocker = useBlocker(() => !allowNavigation.current && (dirty || running));
  const hasSubmission = !!homeTx.hash;
  const locked = running || hasSubmission;
  const error = localError ?? homeTx.error;

  useEffect(() => {
    if (!dirty && !running) return;
    function beforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [dirty, running]);

  useEffect(() => {
    if (error && !running) errorNotice.current?.focus();
  }, [error, running]);

  const resolved = resolve(draft);
  const heirs = heirErrors(draft, resolved, owner);
  const settings = settingsErrors(draft, demo, owner);
  const amountError = fundingError(draft, resolved);
  const stepErrors = step === 1 ? heirs : settings;
  const vis: Vis = {
    blur: (key) => setTouched((old) => ({ ...old, [key]: true })),
    show: (key) => attempted || touched[key] ? stepErrors[key] : undefined,
  };

  function update(change: (before: Draft) => Draft) {
    setDraft(change);
    setDirty(true);
    setLocalError(null);
  }

  function go(next: Step) {
    if (locked || next === step) return;
    if (next < 3 && submissionOwner) {
      saveDraft(null);
      setSalt(newPlanSalt());
      setSubmissionOwner(undefined);
    }
    setDir(next > step ? 1 : -1);
    setStep(next);
    setAttempted(false);
    setTouched({});
    setLocalError(null);
    window.scrollTo({ top: 0 });
    requestAnimationFrame(() => fields.current?.querySelector('h2')?.focus({ preventScroll: true }));
  }

  function showSuccess(id: string, hash?: Hash, satellite?: Address | null) {
    const state: PlanRegistration = {
      id, hash, satellite: satellite ?? undefined, amount: draft.funding,
      names: Object.fromEntries(resolved.heirs.map(({ address, name }) => [address.toLowerCase(), name.trim()])),
    };
    allowNavigation.current = true;
    void navigate(readyPath(id), { replace: true, state });
  }

  async function publish() {
    if (publishing.current) return;
    if (!homeTx.hash && (!owner || Object.keys(heirs).length || Object.keys(settings).length || amountError)) {
      setAttempted(true);
      if (Object.keys(heirs).length) setLocalError('Review your heir addresses and shares before creating the plan.');
      else if (Object.keys(settings).length) setLocalError('Review your contacts, timers, and vault before creating the plan.');
      requestAnimationFrame(() => fields.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-problem]')?.focus());
      return;
    }
    if (!homeTx.hash && submissionOwner && (!owner || !isAddressEqual(submissionOwner, owner))) {
      setLocalError('Reconnect the wallet that started this submission before continuing.');
      return;
    }
    setLocalError(null);
    if (demo) {
      showSuccess(createDemoPlan(planInput(draft, resolved)));
      return;
    }
    publishing.current = true;
    setRunning(true);
    try {
      const input = homeTx.hash ? null : { ...planInput(draft, resolved), feeReserve: feeReserve.data };
      if (input && owner) {
        setSubmissionOwner(owner);
        saveDraft({ draft, salt, owner });
      }
      const result = await homeTx.run(
        () => submitPlan(input!, owner!, salt),
        (hash, replace) => confirmPlan(hash, submissionOwner ?? owner, replace),
      );
      if (result) {
        saveDraft(null);
        void queryClient.invalidateQueries({ queryKey: LATEST_PLAN_KEY });
        showSuccess(result.address, result.hash, result.satellite);
      }
    } catch (error) {
      setLocalError(transactionError(error));
    } finally {
      publishing.current = false;
      setRunning(false);
    }
  }

  function advance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step === 3) {
      void publish();
      return;
    }
    if (Object.keys(stepErrors).length) {
      setAttempted(true);
      requestAnimationFrame(() => fields.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-problem]')?.focus());
      return;
    }
    go(step === 1 ? 2 : 3);
  }

  function stay() { if (blocker.state === 'blocked') blocker.reset(); }

  function leave() {
    if (!demo && !hasSubmission) saveDraft(null);
    if (blocker.state === 'blocked') blocker.proceed();
  }

  const submitLabel = step < 3 ? 'Continue' : running
    ? homeTx.hash ? 'Waiting for Base Sepolia…' : 'Continue in your wallet…'
    : homeTx.hash ? 'Check confirmation' : demo ? 'Create demo plan' : 'Create and fund plan';

  return (
    <div className="pw-page pw-setup enter">
      <header className="pw-heading">
        <div><h1>Create a plan</h1><p>Choose who inherits and set the rules for payout.</p></div>
        {demo ? <span className="pw-setup-demo">Demo mode</span>
          : <Link to="/new?demo=1" className="pw-link">Try demo setup</Link>}
      </header>
      <nav className="pw-stepper" aria-label="Setup steps">
        <ol>
          {STEPS.map((label, index) => {
            const position = (index + 1) as Step;
            return (
              <li key={label}>
                <button type="button" aria-current={step === position ? 'step' : undefined}
                  data-complete={step > position || undefined} disabled={step < position || locked} onClick={() => go(position)}>
                  <span aria-hidden>{step > position ? <Check size={14} className="pop" /> : position}</span>{label}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
      <form className="pw-setup-form" noValidate onSubmit={advance}>
        <div className="pw-setup-columns">
          <div className="pw-setup-fields" ref={fields}>
            {/* Each step slides in from the side you moved toward; the column's height glides between steps. */}
            <AutoHeight>
              <div key={step} className="pw-setup-step slide-in" style={{ '--dir': dir } as CSSProperties}>
                {step === 3 && error && !running && (
                  <div className="pw-setup-error" role="alert" tabIndex={-1} ref={errorNotice}><Notice tone="danger">{error}</Notice></div>
                )}
                {step === 1 && <StepHeirs draft={draft} update={update} resolved={resolved} vis={vis} demo={demo} />}
                {step === 2 && <StepSettings draft={draft} update={update} vis={vis} demo={demo} />}
                {step === 3 && <StepReview draft={draft} resolved={resolved} demo={demo} busy={running} rulesLocked={locked}
                  hash={homeTx.hash} feeReserve={demo ? null : feeReserve.data ?? null}
                  fundingError={attempted ? amountError : undefined}
                  onAmount={(funding) => update((before) => ({ ...before, funding }))} onEdit={go} />}
              </div>
            </AutoHeight>
          </div>
          <SetupSummary draft={draft} resolved={resolved} settings={settings} />
        </div>
        <footer className="pw-setup-footer">
          <div className="pw-setup-back">
            {step === 1 ? <Link to="/my-plan" className="pw-link">Cancel</Link>
              : !locked && <Button variant="ghost" type="button" icon={<ArrowLeft />} onClick={() => go(step === 2 ? 1 : 2)}>Back</Button>}
            <span className="num">Step <Swap k={step}>{step}</Swap> of {STEPS.length}</span>
          </div>
          {step === 3 && !demo && !owner && !homeTx.hash && !running
            ? <WalletButton planLink="/my-plan" direction="up" />
            : <Button type="submit" loading={running} icon={<ArrowRight />}><Swap k={submitLabel}>{submitLabel}</Swap></Button>}
        </footer>
      </form>
      <Sheet open={blocker.state === 'blocked'} onClose={stay} size="sm"
        title={running ? 'Registration in progress' : 'Leave plan setup?'}
        description={running ? 'Return to setup to finish the wallet or network confirmation.'
          : hasSubmission ? 'You can return to setup in this tab to check or finish the transaction.'
            : 'Your draft will be discarded if you leave this page.'}
        footer={<>
          <Button type="button" onClick={stay}>{running ? 'Back to setup' : 'Keep editing'}</Button>
          {!running && <Button type="button" variant="secondary" onClick={leave}>{hasSubmission ? 'Leave setup' : 'Discard draft'}</Button>}
        </>} />
    </div>
  );
}
