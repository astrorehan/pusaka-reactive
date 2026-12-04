import { ArrowLeft } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { ButtonLink } from '../../components/Button';
import { activityPath, planPath } from '../../lib/pusaka/paths';
import { PlanTimeline } from '../plan/LoopTimeline';
import { PlanMessage } from '../plan/PlanMessage';
import { usePlan } from '../plan/usePlan';
import { LatestPlanGate } from './MyPlanScreen';
import '../plan/plan.css';

function PlanActivity({ id }: { id: string }) {
  const view = usePlan(id);
  if (!view.plan) return <PlanMessage view={view} />;
  return (
    <div className="pw-page enter">
      <header className="pw-heading">
        <h1>Activity</h1>
        <ButtonLink to={planPath(view.plan.id)} variant="secondary" icon={<ArrowLeft />}>View plan</ButtonLink>
      </header>
      <PlanTimeline plan={view.plan} simulatedTraces={view.simulated?.traces} />
    </div>
  );
}

export function ActivityScreen() {
  const { id } = useParams();
  return id ? <PlanActivity key={id} id={id} />
    : <LatestPlanGate title="Activity" link={activityPath}>{(plan) => <PlanActivity key={plan} id={plan} />}</LatestPlanGate>;
}
