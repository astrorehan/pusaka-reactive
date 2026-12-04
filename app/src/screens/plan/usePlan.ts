import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { addressFrom, demoDefault } from '../../lib/pusaka/chains';
import { PlanNotFound, readLivePlan } from '../../lib/pusaka/adapter';
import { readDemo } from '../../lib/pusaka/demo';
import { readLiveTimeline } from '../../lib/pusaka/history';
import { unixNow } from '../../lib/pusaka/math';
import { isDemoId } from '../../lib/pusaka/paths';
import type { LoopKind, LoopTrace, Plan } from '../../lib/pusaka/types';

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

/** How long after a change the timeline keeps polling quickly for the loop that caused it. */
const CATCH_UP_SECONDS = 180;

/**
 * True while the plan shows a change the timeline cannot explain yet: a vault Reactive is still creating, a loop
 * in flight, or a fresh proof of life or claim with no matching loop. Explorer indexes can trail the chain by a
 * few seconds, so the newest loop may need more than one read.
 */
export function timelineBehind(plan: Plan, traces: readonly LoopTrace[] | undefined, now: number) {
  if (plan.vaults.some((vault) => vault.state === 'pending')) return true;
  const recent = (at: number | null | undefined) => at != null && now - at < CATCH_UP_SECONDS;
  const list = traces ?? [];
  if (list.some((trace) => !trace.callback && recent(trace.reactive?.timestamp ?? trace.origin?.timestamp))) return true;
  const latest = (kind: LoopKind) => Math.max(0, ...list.filter((trace) => trace.kind === kind).map((trace) => trace.callback?.timestamp ?? 0));
  // A check-in from the app has no loop, so this gives up once the change is no longer recent.
  if (plan.status === 'active' && recent(plan.lastAlive) && Math.max(latest('heartbeat'), latest('vault')) < plan.lastAlive - 2) return true;
  return plan.status === 'review' && plan.claimReason === 'inactivity' && recent(plan.claimOpenedAt)
    && latest('claim') < (plan.claimOpenedAt ?? 0) - 2;
}

export function useTimeline(plan: Plan) {
  // A new proof of life, claim or vault state refetches at once instead of waiting for the next poll.
  const change = [plan.status, plan.lastAlive, plan.claimOpenedAt ?? 0, ...plan.vaults.map((vault) => vault.state)].join(':');
  return useQuery({
    queryKey: [...timelineKey(plan.id), change],
    queryFn: ({ signal }) => readLiveTimeline(plan, signal),
    enabled: !plan.demo,
    placeholderData: keepPreviousData,
    refetchInterval: (query) => timelineBehind(plan, query.state.data?.traces, unixNow()) ? 8_000 : 30_000,
    retry: 1,
  });
}
