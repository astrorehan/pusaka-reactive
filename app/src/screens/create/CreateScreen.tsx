import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useConnection } from 'wagmi';
import { Button } from '../../components/Button';
import { isAddressEqual, type Address, type Hash } from 'viem';
import { confirmPlan, confirmSatellite, newPlanSalt, readPreparedVault, submitPlan, submitSatellite, transactionError } from '../../lib/pusaka/adapter';
import { demoDefault, registry, satelliteFactory } from '../../lib/pusaka/chains';
import { createDemoPlan, demoOwner } from '../../lib/pusaka/demo';
import { readyPath } from '../../lib/pusaka/paths';
import { useTransaction } from '../../lib/pusaka/useTransaction';
import { Progress } from './Progress';
import { StepHeirs } from './StepHeirs';
import { StepSettings } from './StepSettings';
import { StepReview } from './StepReview';
import type { PlanRegistration } from './SuccessScreen';
import { fillExample, fundingError, heirErrors, initialDraft, planInput, resolve, settingsErrors, type Draft, type Step, type Vis } from './model';
import './create.css';

const TITLES = {
  1: ['Choose your heirs', 'Choose how to split the plan and add the addresses that should receive each share.'],
  2: ['Set timing and contacts', 'Pick how long to wait, how long to review a claim, and who you trust to confirm it.'],
  3: ['Review and fund your plan', 'Check your shares and add the initial Base Sepolia deposit.'],
};

type SavedDraft = { draft: Draft; salt: Hash; owner: Address; vaultHash?: Hash };

function readDraft(key: string): SavedDraft | null {
  try {
    const value = sessionStorage.getItem(key);
    return value ? JSON.parse(value) as SavedDraft : null;
  } catch { return null; }
}

function saveDraft(key: string, value: SavedDraft | null) {
  try {
    if (value) sessionStorage.setItem(key, JSON.stringify(value));
    else sessionStorage.removeItem(key);
  } catch { /* The open wizard can still recover its submission. */ }
}

export function CreateScreen() {
  const [params] = useSearchParams();
  const demo = demoDefault || params.get('demo') === '1';
  return <CreateWizard key={params.toString()} demo={demo} initialSplit={params.get('split')} />;
}

function CreateWizard({ demo, initialSplit }: { demo: boolean; initialSplit: string | null }) {
  const navigate = useNavigate();
  const { address } = useConnection();
  const owner = demo ? demoOwner : address;
  const draftKey = `pusaka-create-v2:${registry}`;
  const [saved] = useState(() => demo ? null : readDraft(draftKey));
  const [salt, setSalt] = useState(() => saved?.salt ?? newPlanSalt());
  const [submissionOwner, setSubmissionOwner] = useState(saved?.owner);
  const [preparedHash, setPreparedHash] = useState(saved?.vaultHash);
  const homeTx = useTransaction(demo ? undefined : `pusaka-register:${registry}`);
  const satelliteTx = useTransaction(demo ? undefined : `pusaka-vault:${satelliteFactory}`);
  const [step, setStep] = useState<Step>(homeTx.hash || satelliteTx.hash || saved ? 3 : 1);
  const [draft, setDraft] = useState(() => saved?.draft ?? initialDraft(initialSplit, demo));
  const publishing = useRef(false);
  const [running, setRunning] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [attempted, setAttempted] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const headline = useRef<HTMLHeadingElement>(null);

  useEffect(() => { document.title = 'Create a plan · Pusaka'; }, []);

  const resolved = resolve(draft);
  const heirs = heirErrors(resolved, owner);
  const settings = settingsErrors(draft, demo, owner);
  const amountError = fundingError(draft, resolved);
  const stepErrors = step === 1 ? heirs : settings;
  const vis: Vis = {
    blur: (key) => setTouched((old) => ({ ...old, [key]: true })),
    show: (key) => attempted || touched[key] ? stepErrors[key] : undefined,
  };

  function go(next: Step) {
    if (next < 3 && !demo) {
      saveDraft(draftKey, null);
      setSalt(newPlanSalt());
      setSubmissionOwner(undefined);
      setPreparedHash(undefined);
    }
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

  function showSuccess(id: string, hash?: Hash, vaultHash?: Hash) {
    const state: PlanRegistration = {
      id, hash, vaultHash, amount: draft.funding,
      names: Object.fromEntries(resolved.heirs.map(({ address, name }) => [address.toLowerCase(), name.trim()])),
    };
    void navigate(readyPath(id), { replace: true, state });
  }

  async function publish() {
    if (publishing.current) return;
    if (!homeTx.hash && (!owner || Object.keys(heirs).length || Object.keys(settings).length || amountError)) {
      setAttempted(true);
      if (Object.keys(heirs).length) setLocalError('Review your heir addresses and shares before creating the plan.');
      else if (Object.keys(settings).length) setLocalError('Review your contacts, timers, and vault before creating the plan.');
      return;
    }
    if (!homeTx.hash && submissionOwner && (!owner || !isAddressEqual(submissionOwner, owner))) {
      setLocalError('Reconnect the wallet that started this plan, or go back to start a fresh submission.');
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
      const input = homeTx.hash ? null : planInput(draft, resolved);
      if (input && owner) {
        setSubmissionOwner(owner);
        saveDraft(draftKey, { draft, salt, owner, vaultHash: preparedHash });
      }
      let vault = null;
      let vaultHash = preparedHash;
      if (input?.useSatellite) {
        vault = satelliteTx.hash ? null : await readPreparedVault(owner!, salt);
        if (!vault) {
          const deployed = await satelliteTx.run(() => submitSatellite(input, owner!, salt), confirmSatellite);
          if (!deployed) return;
          vault = deployed.address;
          vaultHash = deployed.hash;
          setPreparedHash(vaultHash);
          saveDraft(draftKey, { draft, salt, owner: owner!, vaultHash });
        }
      }
      const result = await homeTx.run(() => submitPlan(input!, owner!, salt, vault), confirmPlan);
      if (result) {
        saveDraft(draftKey, null);
        showSuccess(result.address, result.hash, vaultHash);
      }
    } catch (error) {
      setLocalError(transactionError(error));
    } finally {
      publishing.current = false;
      setRunning(false);
    }
  }

  return (
    <div className="cr enter">
      <Progress step={step} onStep={go} onBack={step > 1 && !running && !homeTx.hash && !satelliteTx.hash ? () => go(step === 3 ? 2 : 1) : undefined} />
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
      {step === 3 && <StepReview draft={draft} resolved={resolved} demo={demo} account={owner} busy={running}
        hash={homeTx.hash} vaultHash={satelliteTx.hash}
        error={localError ?? homeTx.error ?? satelliteTx.error} fundingError={attempted ? amountError : undefined}
        onAmount={(funding) => { setAttempted(false); setDraft((before) => ({ ...before, funding })); }}
        onEdit={go} onSubmit={() => void publish()} />}
      {step === 2 && attempted && Object.keys(settings).length > 0 && <p className="sr-only" role="alert">Check the plan timing and contacts.</p>}
      {step === 3 && !homeTx.hash && !demo && <p className="cr-public cr-small muted">Addresses and shares are public on-chain. Names stay in this browser.</p>}
    </div>
  );
}
