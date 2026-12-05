import { isAddressEqual, type Address } from 'viem';
import type { PlanAction, PlanStatus } from '../../lib/pusaka/types';

export interface PlanPermissionInput {
  demo: boolean;
  address?: Address;
  owner: Address;
  witness: boolean;
  status: PlanStatus;
  now: number;
  deadline?: number;
  reviewDeadline?: number | null;
}

export interface PlanPermissions {
  connected: boolean;
  isOwner: boolean;
  canManage: boolean;
  canCheckIn: boolean;
  canConfirm: boolean;
  canOpenClaim: boolean;
  canFinalize: boolean;
}

export function resolvePlanPermissions({
  demo, address, owner, witness, status, now, deadline, reviewDeadline,
}: PlanPermissionInput): PlanPermissions {
  const connected = !!address;
  const isOwner = demo || (connected && isAddressEqual(address, owner));

  return {
    connected,
    isOwner,
    canManage: isOwner,
    canCheckIn: isOwner && (status === 'active' || (status === 'review' && reviewDeadline !== null && reviewDeadline !== undefined && now < reviewDeadline)),
    canConfirm: (demo || witness) && status === 'active',
    canOpenClaim: !demo && status === 'active' && deadline !== undefined && now >= deadline,
    canFinalize: !demo && status === 'review' && reviewDeadline !== null && reviewDeadline !== undefined && now >= reviewDeadline,
  };
}

/** Submitted transactions still need a wallet to inspect, even when the action itself is public. */
export function canAccessSubmittedAction(permissions: PlanPermissions, action: PlanAction) {
  if (!permissions.connected) return false;
  if (action === 'openClaim' || action === 'finalizePayout') return true;
  if (action === 'confirmClaim') return permissions.canConfirm;
  return permissions.canManage;
}
