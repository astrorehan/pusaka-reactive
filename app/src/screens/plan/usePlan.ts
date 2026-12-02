import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { addressFrom, demoDefault } from '../../lib/pusaka/chains';
import { PlanNotFound, readLivePlan } from '../../lib/pusaka/adapter';
import { readDemo } from '../../lib/pusaka/demo';
import { readLiveTimeline } from '../../lib/pusaka/history';
import { unixNow } from '../../lib/pusaka/math';
import { isDemoId } from '../../lib/pusaka/paths';
import type { Plan } from '../../lib/pusaka/types';

type LoadIssue = 'invalid' | 'missing' | 'demo-missing' | 'demo-only' | 'network' | 'offline';
const timelineKey = (id: string) => ['loop-timeline', id] as const;

export function usePlan(id: string) {
  const queryClient = useQueryClient();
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
    refetchInterval: (current) => current.state.error instanceof PlanNotFound ? false : 6_000,
    retry: (attempt, error) => !(error instanceof PlanNotFound) && attempt < 1,
  });

  const simulated = demo ? readDemo(id, now) : null;
  const observedAt = query.data?.observedAt;
  const liveNow = observedAt === undefined ? now : observedAt + Math.max(0, now - Math.floor(query.dataUpdatedAt / 1000));
  const issue: LoadIssue | null = demo ? simulated ? null : 'demo-missing'
    : !address ? 'invalid' : demoDefault ? 'demo-only'
      : query.error instanceof PlanNotFound ? 'missing'
        : query.error ? navigator.onLine ? 'network' : 'offline' : null;
  return {
    plan: simulated?.plan ?? query.data,
    simulated,
    now: simulated?.now ?? liveNow,
    issue,
    loading: !!address && !demoDefault && query.isPending,
    refresh: () => {
      if (demo) {
        setNow(unixNow());
        setRevision((revision) => revision + 1);
      } else {
        void query.refetch();
        void queryClient.invalidateQueries({ queryKey: timelineKey(query.data?.id ?? id) });
      }
    },
  };
}

export function useTimeline(plan: Plan) {
  return useQuery({
    queryKey: [...timelineKey(plan.id), plan.status],
    queryFn: ({ signal }) => readLiveTimeline(plan, signal),
    enabled: !plan.demo,
    refetchInterval: 30_000,
    retry: 1,
  });
}
