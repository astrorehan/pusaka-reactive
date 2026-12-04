import type { LoopKind, LoopTrace } from './types';

/** The newest loop, finished or still in flight. Timelines list their traces newest first. */
export function latestTrace(traces: readonly LoopTrace[]) {
  return traces.find((trace) => trace.origin || trace.reactive || trace.callback) ?? null;
}

export const loops = [
  {
    kind: 'vault',
    title: 'Vault on Unichain',
    description: 'Registering the plan on Base Sepolia tells Reactive to create the linked vault on Unichain Sepolia, with the same split, at the address the registration fixed.',
    stages: ['Plan registered on Base', 'Vault requested', 'Vault created on Unichain'],
  },
  {
    kind: 'heartbeat',
    title: 'Proof of life',
    description: 'An outgoing WETH or USDC transfer from your wallet on Base Sepolia or Unichain Sepolia, a deposit into either vault, or a check-in on either chain tells Reactive to restart the waiting time on Base Sepolia.',
    stages: ['Wallet activity', 'Activity recognized', 'Waiting time restarted'],
  },
  {
    kind: 'claim',
    title: 'Claim opens',
    description: 'When the waiting time runs out, a scheduled tick tells Reactive to open the claim. Two of your three trusted contacts can open it sooner.',
    stages: ['Scheduled tick', 'Inactivity detected', 'Claim opened'],
  },
  {
    kind: 'payout',
    title: 'Home payout',
    description: 'A scheduled tick after the review period tells Reactive to pay each heir on Base Sepolia, including WETH or USDC pledged from your wallet.',
    stages: ['Scheduled tick', 'Review checked', 'Heirs paid on Base'],
  },
  {
    kind: 'satellite',
    title: 'Cross-chain payout',
    description: 'The Base payout tells Reactive to pay the same shares from the linked vault on Unichain Sepolia, including tokens pledged from your wallet there.',
    stages: ['Base payout', 'Satellite payout requested', 'Heirs paid on Unichain'],
  },
] as const satisfies ReadonlyArray<{ kind: LoopKind; title: string; description: string; stages: readonly string[] }>;

export const proofOfLifeNote = 'Proof of life is an outgoing WETH or USDC transfer from your wallet on Base Sepolia or Unichain Sepolia (a swap counts), a deposit into either vault, or the check-in button on either chain. Sending plain ETH to someone else emits no log, so it does not count.';
