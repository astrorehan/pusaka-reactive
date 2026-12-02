import { useNavigate } from 'react-router-dom';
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
        <p>Open a link someone shared, enter a Base Sepolia plan address, or use a saved link file.</p>
      </header>
      <section className="pn-card" aria-label="Open a plan"><PlanLinkForm onOpen={(path) => { void navigate(path); }} /></section>
      {latest.data && <ButtonLink to={planPath(latest.data)} variant="secondary" icon={<ArrowRight />}>Open my latest plan</ButtonLink>}
      {!!address && !demoDefault && latest.isLoading && <p className="pn-note" role="status">Looking for your latest plan…</p>}
      {latest.isSuccess && !latest.data && <p className="pn-note" role="status">This wallet has no registered plan.</p>}
      {latest.isError && <p className="pn-note" role="status">Your latest registered plan is temporarily unavailable. You can still open it by address.</p>}
      <div className="pn-actions"><ButtonLink to="/demo" variant="ghost">Try the demo</ButtonLink><ButtonLink to="/new" variant="ghost">Create a plan</ButtonLink></div>
    </div>
  );
}
