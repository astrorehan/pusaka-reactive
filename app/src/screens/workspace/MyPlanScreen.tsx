import type { ReactNode } from 'react';
import { Plus, ShieldCheck } from 'lucide-react';
import { useConnection } from 'wagmi';
import { Button, ButtonLink } from '../../components/Button';
import { demoDefault } from '../../lib/pusaka/chains';
import { PlanScreen } from '../plan/PlanScreen';
import { useLatestPlan } from './currentPlan';

export function LatestPlanGate({ title, children }: { title: string; children: (id: string) => ReactNode }) {
  const latest = useLatestPlan();
  const { address, status } = useConnection();
  if (latest.data) return children(latest.data);

  const busy = !demoDefault && (latest.isLoading || status === 'reconnecting');
  const message = demoDefault ? 'Create a demo plan to try the setup in this browser.'
    : busy ? 'Looking for your latest plan on Base Sepolia…'
      : latest.isError ? 'Base Sepolia couldn’t return your latest plan. You can also open it by address.'
        : address ? 'This wallet has no registered inheritance plan.'
          : 'Connect a wallet to open its latest inheritance plan, or start a new one.';

  return (
    <div className="pw-page enter">
      <header className="pw-heading"><h1>{title}</h1></header>
      <section className="pw-card pw-empty" aria-label="Latest plan">
        <span className="pw-symbol pw-symbol--accent"><ShieldCheck size={21} aria-hidden /></span>
        <p role={latest.isError || busy ? 'status' : undefined}>{message}</p>
        {!busy && (latest.isError
          ? <div className="pn-actions">
            <Button type="button" onClick={() => { void latest.refetch(); }}>Try again</Button>
            <ButtonLink to="/plan" variant="secondary">Find a plan</ButtonLink>
          </div>
          : <ButtonLink to={demoDefault ? '/new?demo=1' : '/new'} icon={<Plus />}>Create a plan</ButtonLink>)}
      </section>
    </div>
  );
}

export function MyPlanScreen() {
  return <LatestPlanGate title="My plan">{(id) => <PlanScreen planId={id} />}</LatestPlanGate>;
}
