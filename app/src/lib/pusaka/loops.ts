import type { LoopKind } from './types';

export const loops = [
  {
    kind: 'heartbeat',
    title: 'Proof of life',
    description: 'An outgoing transfer of a watched token on a supported chain tells Reactive to restart the waiting time on Base Sepolia.',
    stages: ['Outgoing token transfer', 'Activity recognized', 'Waiting time restarted'],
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
    description: 'A scheduled tick after the review period tells Reactive to pay each heir on Base Sepolia.',
    stages: ['Scheduled tick', 'Review checked', 'Heirs paid on Base'],
  },
  {
    kind: 'satellite',
    title: 'Cross-chain payout',
    description: 'The Base payout tells Reactive to pay the same shares from the linked vault on Unichain Sepolia.',
    stages: ['Base payout', 'Satellite payout requested', 'Heirs paid on Unichain'],
  },
] as const satisfies ReadonlyArray<{ kind: LoopKind; title: string; description: string; stages: readonly string[] }>;

export const proofOfLifeNote = 'Sending plain ETH emits no log and does not count as proof of life. An outgoing transfer or swap involving a watched token counts. The check-in button always counts.';
