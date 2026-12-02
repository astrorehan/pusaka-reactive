import { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { PlanMessage } from './PlanMessage';
import { PlanView } from './PlanView';
import { usePlan } from './usePlan';
import './plan.css';

export function PlanScreen() {
  const { id = '' } = useParams();
  const view = usePlan(id);
  useEffect(() => { document.title = 'Inheritance plan · Pusaka'; }, []);
  return view.plan ? <PlanView key={id} plan={view.plan} view={view} /> : <PlanMessage view={view} />;
}
