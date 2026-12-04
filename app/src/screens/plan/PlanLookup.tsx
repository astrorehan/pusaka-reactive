import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Link2 } from 'lucide-react';
import { useConnection } from 'wagmi';
import { ButtonLink } from '../../components/Button';
import { demoDefault } from '../../lib/pusaka/chains';
import { planPath } from '../../lib/pusaka/paths';
import { PlanLinkForm } from '../home/OpenLinkDialog';
import { useLatestPlan } from '../workspace/currentPlan';
import './plan.css';

export function PlanLookup() {
  const navigate = useNavigate();
  const { address } = useConnection();
  const latest = useLatestPlan();
  return (
    <div className="pn pn-lookup enter">
      <header>
        <span className="pn-network-icon" aria-hidden><Link2 size={20} /></span>
        <h1>Find a plan</h1>
        <p>
          Paste the plan link someone sent you. You can also enter the plan’s ID (its contract address on Base Sepolia, starting with 0x)
          or open the pusaka-plan.txt file you downloaded.
        </p>
      </header>
      <section className="pn-card" aria-label="Open a plan"><PlanLinkForm onOpen={(path) => { void navigate(path); }} /></section>
      {latest.data && <ButtonLink to={planPath(latest.data)} variant="secondary" icon={<ArrowRight />}>Open my latest plan</ButtonLink>}
      {!!address && !demoDefault && latest.isLoading && <p className="pn-note" role="status">Looking for your latest plan…</p>}
      {latest.isSuccess && !latest.data && <p className="pn-note" role="status">This wallet has no registered plan.</p>}
      {latest.isError && <p className="pn-note" role="status">Your latest registered plan is temporarily unavailable. You can still open it by address.</p>}
      <p className="pn-note">No link? If you were named as an heir, <Link to="/for-me">find plans with your wallet address</Link>.</p>
      <div className="pn-actions"><ButtonLink to="/demo" variant="ghost">Try the demo</ButtonLink><ButtonLink to="/new" variant="ghost">Create a plan</ButtonLink></div>
    </div>
  );
}
