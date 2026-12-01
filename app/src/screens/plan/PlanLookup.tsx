import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Link2 } from 'lucide-react';
import { useConnection } from 'wagmi';
import { ButtonLink } from '../../components/Button';
import { StateMessage } from '../../components/StateMessage';
import { readLatestPlan } from '../../lib/pusaka/adapter';
import { demoDefault } from '../../lib/pusaka/chains';
import { planPath } from '../../lib/pusaka/paths';
import { PlanLinkForm } from '../home/OpenLinkDialog';

export function PlanLookup() {
  const navigate = useNavigate();
  const { address } = useConnection();
  const latest = useQuery({
    queryKey: ['latest-plan', address],
    queryFn: () => readLatestPlan(address!),
    enabled: !!address && !demoDefault,
  });
  useEffect(() => { document.title = 'Find a plan · Pusaka'; }, []);
  return (
    <StateMessage icon={<Link2 />} title="Find a plan" text="Use a shared heir link or the plan’s address on Base Sepolia."
      actions={<>
        {latest.data && <ButtonLink to={planPath(latest.data)}>Open my plan</ButtonLink>}
        <ButtonLink to="/plan/demo" variant="secondary">Open the demo</ButtonLink>
      </>}>
      <PlanLinkForm onOpen={(path) => { void navigate(path); }} />
    </StateMessage>
  );
}
