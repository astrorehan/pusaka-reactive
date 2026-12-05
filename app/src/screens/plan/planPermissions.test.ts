import { describe, expect, it } from 'vitest';
import type { Address } from 'viem';
import { canAccessSubmittedAction, resolvePlanPermissions } from './planPermissions';

const OWNER = `0x${'1'.repeat(40)}` as Address;
const WITNESS = `0x${'2'.repeat(40)}` as Address;
const OTHER = `0x${'3'.repeat(40)}` as Address;
const NOW = 1_800_000_000;

function permissions(overrides: Partial<Parameters<typeof resolvePlanPermissions>[0]> = {}) {
  return resolvePlanPermissions({
    demo: false,
    address: undefined,
    owner: OWNER,
    witness: false,
    status: 'active',
    now: NOW,
    deadline: NOW - 1,
    reviewDeadline: null,
    ...overrides,
  });
}

describe('resolvePlanPermissions', () => {
  it('keeps wallet-only controls hidden for a disconnected visitor', () => {
    const result = permissions();

    expect(result.canManage).toBe(false);
    expect(result.canCheckIn).toBe(false);
    expect(result.canConfirm).toBe(false);
    expect(result.canOpenClaim).toBe(true);
    expect(canAccessSubmittedAction(result, 'checkIn')).toBe(false);
    expect(canAccessSubmittedAction(result, 'openClaim')).toBe(false);

    const finalized = permissions({ status: 'review', deadline: undefined, reviewDeadline: NOW });
    expect(finalized.canFinalize).toBe(true);
  });

  it('gives a connected non-owner only public claim actions', () => {
    const result = permissions({ address: OTHER });

    expect(result.canManage).toBe(false);
    expect(result.canCheckIn).toBe(false);
    expect(result.canConfirm).toBe(false);
    expect(result.canOpenClaim).toBe(true);
    expect(canAccessSubmittedAction(result, 'checkIn')).toBe(false);
    expect(canAccessSubmittedAction(result, 'openClaim')).toBe(true);
  });

  it('gives the owner management permissions', () => {
    const result = permissions({ address: OWNER });

    expect(result.canManage).toBe(true);
    expect(result.canCheckIn).toBe(true);
    expect(result.canConfirm).toBe(false);
    expect(canAccessSubmittedAction(result, 'cancelPlan')).toBe(true);
  });

  it('gives an unconfirmed witness contact permission', () => {
    const result = permissions({ address: WITNESS, witness: true });

    expect(result.canManage).toBe(false);
    expect(result.canCheckIn).toBe(false);
    expect(result.canConfirm).toBe(true);
    expect(canAccessSubmittedAction(result, 'confirmClaim')).toBe(true);
  });

  it('keeps demo owner and contact permissions available', () => {
    const result = permissions({ demo: true, witness: false });

    expect(result.canManage).toBe(true);
    expect(result.canCheckIn).toBe(true);
    expect(result.canConfirm).toBe(true);
    expect(result.canOpenClaim).toBe(false);
    expect(result.canFinalize).toBe(false);
  });

  it('allows a connected visitor to finalize after the review deadline', () => {
    const result = permissions({ address: OTHER, status: 'review', deadline: undefined, reviewDeadline: NOW });

    expect(result.canManage).toBe(false);
    expect(result.canFinalize).toBe(true);
    expect(canAccessSubmittedAction(result, 'finalizePayout')).toBe(true);
  });
});
