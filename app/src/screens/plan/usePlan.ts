import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { addressFrom, demoDefault } from '../../lib/pusaka/chains';
import { readLivePlan } from '../../lib/pusaka/adapter';
import { readDemo } from '../../lib/pusaka/demo';
import { readLiveTimeline } from '../../lib/pusaka/history';
import { unixNow } from '../../lib/pusaka/math';
import { isDemoId } from '../../lib/pusaka/paths';
import type { Plan } from '../../lib/pusaka/types';

export function usePlan(id: string) {
  const demo = isDemoId(id);
  const address = demo ? null : addressFrom(id);
  const [now, setNow] = useState(unixNow);
  const [, setRevision] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(unixNow()), 1_000);
    return () => window.clearInterval(timer);
  }, []);
  const query = useQuery({
    queryKey: ['plan', address],
    queryFn: () => readLivePlan(address!),
    enabled: !!address && !demoDefault,
    refetchInterval: 6_000,
    retry: 1,
  });

  const simulated = demo ? readDemo(id, now) : null;
  const issue = demo
    ? simulated ? null : 'This demo plan is missing from this browser. You can open the example or make another demo plan.'
    : !address ? 'Enter a valid Base Sepolia plan address.'
      : demoDefault ? 'This build is in demo mode. Open the example plan to explore the full lifecycle.'
        : query.error?.message ?? null;
  return {
    plan: simulated?.plan ?? query.data,
    simulated,
    now: simulated?.now ?? now,
    issue,
    loading: !!address && !demoDefault && query.isPending,
    refresh: () => {
      if (demo) {
        setNow(unixNow());
        setRevision((revision) => revision + 1);
      } else void query.refetch();
    },
  };
}

export function useTimeline(plan: Plan) {
  return useQuery({
    queryKey: ['loop-timeline', plan.id, plan.status],
    queryFn: ({ signal }) => readLiveTimeline(plan, signal),
    enabled: !plan.demo,
    refetchInterval: 30_000,
    retry: 1,
  });
}
