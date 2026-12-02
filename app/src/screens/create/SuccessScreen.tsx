import { useEffect, useRef, useState } from 'react';
import { useBlocker, useLocation, useParams } from 'react-router-dom';
import { ArrowRight, Check, Download, Link2, Share2 } from 'lucide-react';
import type { Hash } from 'viem';
import { Button, ButtonLink } from '../../components/Button';
import { CopyButton } from '../../components/CopyButton';
import { Logo } from '../../components/Logo';
import { downloadFile } from '../../lib/download';
import { formatEth, heirColor } from '../../lib/format';
import { parseFunding } from '../../lib/pusaka/math';
import { absolutePlanLink, planPath } from '../../lib/pusaka/paths';
import { TxLink } from '../plan/bits';
import { PlanMessage } from '../plan/PlanMessage';
import { SharePanel } from '../plan/SharePanel';
import { usePlan } from '../plan/usePlan';
import { LeaveDialog } from './LeaveDialog';
import '../plan/plan.css';
import './create.css';

export interface PlanRegistration {
  id: string;
  amount: string;
  hash?: Hash;
  vaultHash?: Hash;
  names: Record<string, string>;
}

export function SuccessScreen() {
  const { id = '' } = useParams();
  const { state } = useLocation();
  const registration = state?.id === id ? state as PlanRegistration : null;
  const view = usePlan(id);
  useEffect(() => { document.title = 'Plan ready · Pusaka'; }, []);
  return registration || view.plan ? <SuccessDetail key={id} id={id} registration={registration} view={view} /> : <PlanMessage view={view} />;
}

function SuccessDetail({ id, registration, view }: { id: string; registration: PlanRegistration | null; view: ReturnType<typeof usePlan> }) {
  const [saved, setSaved] = useState('');
  const [leaving, setLeaving] = useState(false);
  const [share, setShare] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const blocker = useBlocker(!!registration && !saved && !leaving && !share);
  const base = view.plan;
  const plan = base && registration ? { ...base, heirs: base.heirs.map((heir) => ({
    ...heir, name: registration.names[heir.address.toLowerCase()] || heir.name,
  })) } : base;
  const demo = plan?.demo ?? !registration?.hash;
  const path = planPath(id);
  const url = absolutePlanLink(path);
  const amount = registration ? parseFunding(registration.amount) : null;

  useEffect(() => { title.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    if (!registration || saved || leaving) return;
    function beforeUnload(event: BeforeUnloadEvent) { event.preventDefault(); }
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [registration, saved, leaving]);

  function download() {
    downloadFile('pusaka-plan.txt', url + '\n\nPusaka inheritance plan\nOpen this link to view the plan and share it with your heirs.\n', 'text/plain;charset=utf-8');
    setSaved('Plan link downloaded.');
  }
  function leave(save: boolean) {
    if (save) download();
    setLeaving(true);
    if (blocker.state === 'blocked') blocker.proceed();
  }

  return (
    <div className="cr cr-success enter">
      <header className="cr-success__hero">
        <div className="cr-success__bloom"><Logo size={108} bloom="once" petalColors={(plan?.heirs ?? []).slice(0, 4).map((_, index) => heirColor(index))} /></div>
        <h1 ref={title} className="cr-success__title" tabIndex={-1}>{demo ? 'Your demo plan is ready' : 'Your plan is registered'}</h1>
        <p className="cr-success__lead">
          {amount !== null && <><strong className="num">{formatEth(amount)}</strong> {demo ? 'in simulated funding.' : 'deposited on Base Sepolia.'}{' '}</>}
          {demo ? 'Open your plan to try check-ins, claims and payouts.' : 'Open your plan to fund its callback reserves and check how Reactive is following it.'}
        </p>
      </header>
      <section className="cr-linkcard" aria-labelledby="link-title">
        <h2 id="link-title" className="cr-linkcard__title"><Link2 aria-hidden /> Your plan link</h2>
        <p>{demo ? 'This demo is saved in your browser.' : 'Save a copy for yourself and share it with your heirs so they can follow their payout.'}</p>
        <div className="cr-linkcard__url">
          <span className="cr-linkcard__text mono" title={url}>{url}</span>
          <CopyButton value={url} label="Copy plan link" onCopied={() => setSaved('Plan link copied.')} />
        </div>
        <div className="cr-linkcard__actions">
          <ButtonLink to={path} size="lg" block icon={<ArrowRight />}>Open my plan</ButtonLink>
          <div className="cr-linkcard__more">
            <Button type="button" variant="secondary" icon={<Download />} onClick={download}>Download link</Button>
            {plan && <Button type="button" variant="secondary" icon={<Share2 />} onClick={() => setShare(true)}>Share</Button>}
          </div>
        </div>
        {saved && <p className="cr-linkcard__status" role="status"><Check aria-hidden /> {saved}</p>}
      </section>
      {(registration?.hash || registration?.vaultHash) && (
        <div className="cr-success__transactions">
          {registration.hash && <TxLink network="base" hash={registration.hash}>Base registration</TxLink>}
          {registration.vaultHash && <TxLink network="unichain" hash={registration.vaultHash}>Unichain vault</TxLink>}
        </div>
      )}
      {plan && <SharePanel open={share} onClose={() => setShare(false)} plan={plan} now={view.now} owner onShare={() => setSaved('Plan link saved.')} />}
      <LeaveDialog open={blocker.state === 'blocked'} onStay={() => { if (blocker.state === 'blocked') blocker.reset(); }} onSave={() => leave(true)} onLeave={() => leave(false)} />
    </div>
  );
}
