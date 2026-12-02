import { useParams } from 'react-router-dom';
import { PlanMessage } from './PlanMessage';
import { PlanView } from './PlanView';
import { usePlan } from './usePlan';
import './plan.css';

export function PlanScreen({ planId }: { planId?: string }) {
  const { id: routeId = '' } = useParams();
  const id = planId ?? routeId;
  const view = usePlan(id);
  return view.plan ? <PlanView key={id} plan={view.plan} view={view} /> : <PlanMessage view={view} />;
}
