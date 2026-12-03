import type { Address, Hash } from 'viem';
import type { LoopKind, LoopTrace, Network } from './types';

/**
 * Live testnet run on the current deployment: a faraid split (wife, son, daughter, mother) with a 10% bequest,
 * a Unichain vault created by Reactive, and USDC pledged from the owner's wallet on both chains.
 */
export const recordedPlan: Address = '0xa71f524f9890Acee091A6Ee456792119088d4BAA';

function hop(chain: Network, hash: Hash, timestamp: number) { return { chain, hash, timestamp }; }

const basePayout = hop('base', '0x5b175920f8e4c8f5684abee8a34343b75aac2bd1e0bc349c5ab3c6bbbf5a1c6b', 1796298996);

// Block timestamps from the published testnet run, including cross-chain clock differences.
export const recordedLoops = {
  vault: {
    id: 'vault:0x56720d796a5cfcae534075aef1d4847b56d8f7dc2a92b98023eeeb5eaa356a48', kind: 'vault',
    origin: hop('base', '0x2de107b45814ddf126f222575c4cb8ccd4b2e0a4ec2478e30ba9d86876594b03', 1796298509),
    reactive: hop('lasna', '0xf44ea89e7cb98ac7c5f18ddf6e97ea162d4fdb2d4e7555f94000f185d2cfc061', 1796298508),
    callback: hop('unichain', '0x56720d796a5cfcae534075aef1d4847b56d8f7dc2a92b98023eeeb5eaa356a48', 1796298511),
  },
  heartbeat: {
    id: 'heartbeat:0xfc53bdc3860365953be0c12851a045abf9a941190e74608c3c67ee2eaae6ac05', kind: 'heartbeat',
    origin: hop('unichain', '0x4c89d1316aa9b8b9f1bcca7b375f99a6f54af024d9577fdc65edc2ce4a33d3e1', 1796298533),
    reactive: hop('lasna', '0x6866cdb0eead2db95ce7738d4cdbe0c033afcf17c855cd2f69ad2abc478d7aaf', 1796298532),
    callback: hop('base', '0xfc53bdc3860365953be0c12851a045abf9a941190e74608c3c67ee2eaae6ac05', 1796298534),
  },
  claim: {
    id: 'claim:0x7fe6f7f24c26a4cbc51b262ebe677250ad1b0de82494d429cd423565c12438c2', kind: 'claim',
    origin: hop('lasna', '0x5b5398bb748de2a9665349baa88dfc216e4a88acd7f47c55c3121555399acc0b', 1796298781),
    reactive: hop('lasna', '0x6bcb4db0ee1c84ed0e5e49904ebb33f8c1705d525166c85a314cec4cc078e384', 1796298782),
    callback: hop('base', '0x7fe6f7f24c26a4cbc51b262ebe677250ad1b0de82494d429cd423565c12438c2', 1796298784),
  },
  payout: {
    id: 'payout:' + basePayout.hash, kind: 'payout',
    origin: hop('lasna', '0x8736fc11fc133abb14b3f9d478f0ff9439680d1398e7c0dbf376bea04fa4a4b8', 1796298993),
    reactive: hop('lasna', '0xa1c90d3eb0f69e91517948e644986d7446d3b827afee2781773c53c1e18fb6e6', 1796298994),
    callback: basePayout,
  },
  satellite: {
    id: 'satellite:0xdf4f8075fb0662d39f8d68afcb829f17d5ec848170169327e2879f5e41a7c053', kind: 'satellite',
    origin: basePayout,
    reactive: hop('lasna', '0x7209fce95ece041ecf54fd1de6e22a8c735ce7b94d492295d70c543a3d9b37ab', 1796298996),
    callback: hop('unichain', '0xdf4f8075fb0662d39f8d68afcb829f17d5ec848170169327e2879f5e41a7c053', 1796298999),
  },
} satisfies Record<LoopKind, LoopTrace>;
