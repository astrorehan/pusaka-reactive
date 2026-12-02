import type { UseQueryResult } from '@tanstack/react-query';
import { useOutletContext } from 'react-router-dom';
import type { Address } from 'viem';

export const LATEST_PLAN_KEY = ['latest-plan'] as const;

export function useLatestPlan() {
  return useOutletContext<UseQueryResult<Address | null, Error>>();
}
