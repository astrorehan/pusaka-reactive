import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, FlaskConical, Plus, ShieldCheck } from 'lucide-react';
import { useConnection } from 'wagmi';
import { Button, ButtonLink } from '../../components/Button';
import { formatEth } from '../../lib/format';
import { demoDefault } from '../../lib/pusaka/chains';
import { listDemoPlans, type DemoSummary } from '../../lib/pusaka/demo';
import { planPath } from '../../lib/pusaka/paths';
import { PlanScreen } from '../plan/PlanScreen';
import { formatShortDateTime } from '../plan/time';
import { useLatestPlan } from './currentPlan';

/** Demo plans live only in this browser, so the workspace lists them instead of saying there is no plan. */
function DemoPlans({ plans, link }: { plans: DemoSummary[]; link: (id: string) => string }) {
  return (
    <section className="pw-card pw-demo-plans" aria-labelledby="demo-plans-title">
      <div className="pw-card-heading">
        <div>
          <h2 id="demo-plans-title">Your demo plans in this browser</h2>
          <p>Demo plans use simulated money and are saved only in this browser. Nothing was sent on-chain.</p>
        </div>
        <span className="pw-symbol"><FlaskConical size={18} aria-hidden /></span>
      </div>
      <ul>
        {plans.map((plan) => (
          <li key={plan.id}>
            <Link to={link(plan.id)} className="pw-demo-plan">
              <span>
                <strong>Demo plan from {formatShortDateTime(plan.createdAt * 1000)}</strong>
                <small>{plan.heirs} {plan.heirs === 1 ? 'heir' : 'heirs'} · {formatEth(plan.funding)} simulated</small>
              </span>
              <ChevronRight size={18} aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function LatestPlanGate({ title, children, link = planPath }: {
  title: string;
  children: (id: string) => ReactNode;
  /** Where a listed demo plan opens: the plan itself, or its activity. */
  link?: (id: string) => string;
}) {
  const latest = useLatestPlan();
  const { address, status } = useConnection();
  const [demos] = useState(listDemoPlans);
  if (latest.data) return children(latest.data);

  const busy = !demoDefault && (latest.isLoading || status === 'reconnecting');
  const message = demoDefault ? demos.length ? 'Open one of your demo plans below, or create another.' : 'Create a demo plan to try the setup in this browser.'
    : busy ? 'Looking for your latest plan on Base Sepolia…'
      : latest.isError ? 'Base Sepolia couldn’t return your latest plan. You can also open it by address.'
        : address ? 'This wallet has no registered inheritance plan.'
          : 'Connect a wallet to open your real plan, or start a new one.' + (demos.length ? ' Your demo plans are listed below.' : '');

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
      {demos.length > 0 && <DemoPlans plans={demos} link={link} />}
    </div>
  );
}

export function MyPlanScreen() {
  return <LatestPlanGate title="My plan">{(id) => <PlanScreen planId={id} />}</LatestPlanGate>;
}
