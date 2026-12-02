import { useQuery } from '@tanstack/react-query';
import { Outlet } from 'react-router-dom';
import { useConnection } from 'wagmi';
import { readLatestPlan } from '../../lib/pusaka/adapter';
import { demoDefault } from '../../lib/pusaka/chains';
import { LATEST_PLAN_KEY } from './currentPlan';
import { WorkspaceLayout } from './WorkspaceLayout';

export function WorkspacePlanLayout() {
  const { address } = useConnection();
  const latest = useQuery({
    queryKey: [...LATEST_PLAN_KEY, address],
    queryFn: () => readLatestPlan(address!),
    enabled: !!address && !demoDefault,
    staleTime: 15_000,
    retry: 1,
  });

  return (
    <WorkspaceLayout latestPlan={latest.data}>
      <Outlet context={latest} />
    </WorkspaceLayout>
  );
}
