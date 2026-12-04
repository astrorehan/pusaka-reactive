import { useEffect, useRef, useState } from 'react';
import { useBlocker, useLocation, useParams } from 'react-router-dom';
import { ArrowRight, Check, Download, Link2, ListChecks, Share2 } from 'lucide-react';
import type { Address, Hash } from 'viem';
import { Button, ButtonLink } from '../../components/Button';
import { CopyButton } from '../../components/CopyButton';
import { Logo } from '../../components/Logo';
import { downloadFile } from '../../lib/download';
import { formatEth, heirColor, shortAddress } from '../../lib/format';
import { networks } from '../../lib/pusaka/chains';
import { parseFunding } from '../../lib/pusaka/math';
import { rememberHeirNames } from '../../lib/pusaka/names';
import { absolutePlanLink, heirPath, planPath } from '../../lib/pusaka/paths';
import type { Plan } from '../../lib/pusaka/types';
import { AddressLabel, TxLink } from '../plan/bits';
import { heirLabel } from '../plan/planLabels';
import { PlanMessage } from '../plan/PlanMessage';
import { SharePanel } from '../plan/SharePanel';
import { usePlan } from '../plan/usePlan';
import { LeaveDialog } from './LeaveDialog';
import '../plan/plan.css';
import './success.css';

export interface PlanRegistration {
  id: string;
  amount: string;
  hash?: Hash;
  /** Unichain vault address fixed by the Base registration; Reactive creates the vault there shortly after. */
  satellite?: Address;
  names: Record<string, string>;
}

export function SuccessScreen() {
  const { id = '' } = useParams();
  const { state } = useLocation();
  const registration = state?.id === id ? state as PlanRegistration : null;
  const view = usePlan(id);
  return registration || view.plan ? <SuccessDetail key={id} id={id} registration={registration} view={view} /> : <PlanMessage view={view} />;
}

function SuccessDetail({ id, registration, view }: { id: string; registration: PlanRegistration | null; view: ReturnType<typeof usePlan> }) {
  const [saved, setSaved] = useState('');
  const [leaving, setLeaving] = useState(false);
  const [share, setShare] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const blocker = useBlocker(!!registration && !saved && !leaving && !share);
  const base = view.plan;
  // Router state is gone after a reload, so the names are also kept in this browser.
  const plan = base && { ...base, heirs: base.heirs.map((heir) => ({
    ...heir, name: registration?.names[heir.address.toLowerCase()] || heirLabel(base, heir),
  })) };
  const demo = plan?.demo ?? !registration?.hash;
  const path = planPath(id);
  const url = absolutePlanLink(path);
  const amount = registration ? parseFunding(registration.amount) : null;

  useEffect(() => { title.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    if (registration) rememberHeirNames(id, Object.entries(registration.names).map(([address, name]) => ({ address, name })));
  }, [id, registration]);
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
    <div className="pw-page pw-success enter">
      <header className="pw-heading pw-success-heading">
        <div className="pw-success-mark"><Logo size={64} bloom="once" petalColors={(plan?.heirs ?? []).slice(0, 4).map((_, index) => heirColor(index))} /></div>
        <div>
          <h1 ref={title} tabIndex={-1}>{demo ? 'Your demo plan is ready' : 'Your plan is registered'}</h1>
          <p>
            {amount !== null && <><strong className="num">{formatEth(amount)}</strong> {demo ? 'in simulated funding.' : 'deposited on Base Sepolia.'}{' '}</>}
            {demo ? 'Open your plan to try check-ins, claims and payouts.'
              : 'Open your plan to check that Reactive Network is watching it, and to top up its automation fees (callback reserves) when needed.'}
          </p>
        </div>
      </header>
      <section className="pw-card" aria-labelledby="link-title">
        <h2 id="link-title" className="pw-success-link-title"><Link2 aria-hidden /> Your plan link</h2>
        <p>{demo ? 'This demo plan is saved in this browser only. You’ll find it again under My plan, or with this link.'
          : 'Save a copy for yourself and share it with your heirs so they can follow their payout. The link only shows the plan; nobody can move money with it.'}</p>
        <div className="pw-success-url">
          <span className="mono" title={url}>{url}</span>
          <CopyButton value={url} label="Copy plan link" onCopied={() => setSaved('Plan link copied.')} />
        </div>
        <div className="pn-actions pw-success-actions">
          <ButtonLink to={path} icon={<ArrowRight />}>Open my plan</ButtonLink>
          <Button type="button" variant="secondary" icon={<Download />} onClick={download}>Download link</Button>
          {plan && <Button type="button" variant="secondary" icon={<Share2 />} onClick={() => setShare(true)}>Share</Button>}
        </div>
        {saved && <p className="pw-success-status" role="status"><Check size={16} aria-hidden /> {saved}</p>}
      </section>
      {!demo && <NextSteps plan={plan} satellite={registration?.satellite} funded={!!amount} />}
      {registration?.hash && (
        <div className="pn-actions pw-success-status">
          <TxLink network="base" hash={registration.hash}>Base registration</TxLink>
        </div>
      )}
      {plan && <SharePanel open={share} onClose={() => setShare(false)} plan={plan} now={view.now} owner onShare={() => setSaved('Plan link saved.')} />}
      <LeaveDialog open={blocker.state === 'blocked'} onStay={() => { if (blocker.state === 'blocked') blocker.reset(); }} onSave={() => leave(true)} onLeave={() => leave(false)} />
    </div>
  );
}

function NextSteps({ plan, satellite, funded }: { plan?: Plan; satellite?: Address; funded: boolean }) {
  const unichain = plan?.vaults.find(({ chain }) => chain === 'unichain');
  const vault = unichain?.address ?? satellite;
  const created = !!unichain && unichain.state !== 'pending' && unichain.state !== 'unknown';
  return (
    <section className="pw-card" aria-labelledby="next-title">
      <h2 id="next-title" className="pw-success-link-title"><ListChecks aria-hidden /> Next steps</h2>
      <ol className="pw-success-steps">
        <li>
          <strong>Fund the plan</strong>
          <span>{funded ? 'You can add more ETH at any time with Deposit in Plan vaults.' : 'Deposit ETH with Deposit in Plan vaults on the plan page.'}</span>
        </li>
        <li>
          <strong>Pledge WETH or USDC (optional)</strong>
          <span>Pledged tokens stay in your wallet. The vault collects them only at payout, and you can revoke the pledge at any time.</span>
        </li>
        {vault && (
          <li>
            <strong>{created ? 'Unichain vault created' : 'Wait for the Unichain vault'}</strong>
            <span>{created ? 'Reactive has created the linked vault on ' + networks.unichain.label + '.'
              : 'Reactive creates the linked vault on ' + networks.unichain.label + ' within a few minutes. Its address is already final, so you can send ETH or tokens to it now, and you can prepay its callback fees with Fund fees.'}</span>
            <AddressLabel address={vault} chain="unichain" demo={false} label="Copy Unichain vault address" />
          </li>
        )}
        <li>
          <strong>Share heir links</strong>
          <span>Each heir can follow their share and payout from their own link.</span>
          {plan && plan.heirs.length > 0 && (
            <ul className="pw-success-heirs">
              {plan.heirs.map((heir) => {
                const name = heir.name ?? shortAddress(heir.address);
                return (
                  <li key={heir.address}>
                    <span title={heir.address}>{name}</span>
                    <CopyButton size="sm" value={absolutePlanLink(heirPath(plan.id, heir.address))} label={'Copy heir link for ' + name} />
                  </li>
                );
              })}
            </ul>
          )}
        </li>
        <li>
          <strong>Everyday transfers count as check-ins</strong>
          <span>Sending WETH or USDC from your wallet on Base or Unichain restarts the waiting period. Plain ETH transfers do not, so use Check in after ETH-only activity.</span>
        </li>
      </ol>
    </section>
  );
}
