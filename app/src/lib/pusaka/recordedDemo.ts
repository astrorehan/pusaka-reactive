import type { Address, Hash } from 'viem';
import type { LoopKind, LoopTrace, Network } from './types';

export const recordedPlan: Address = '0xBC931643090Aa895F718DA18637C36180619CEA8';

function hop(chain: Network, hash: Hash, timestamp: number) { return { chain, hash, timestamp }; }

const basePayout = hop('base', '0xea430095dab31147404daff26425b1af968d222f08e231ab7a5378b400b0402d', 1796206183);

// Block timestamps from the published testnet run, including cross-chain clock differences.
export const recordedLoops = {
  heartbeat: {
    id: 'heartbeat:0x3f8433bd6c41c9d606d7c672d74392b5750594a4bc14f0dbd1ef19902ff778e0', kind: 'heartbeat',
    origin: hop('base', '0x7a1e755bfb7da2c13e7523019a79915299b9996ca27e183139dc3e11a73d1a3e', 1796205846),
    reactive: hop('lasna', '0xbf5c35bace3286bb8b0056077f8e1a95d034a8d727a9fd9997572b715b319632', 1796205846),
    callback: hop('base', '0x3f8433bd6c41c9d606d7c672d74392b5750594a4bc14f0dbd1ef19902ff778e0', 1796205847),
  },
  claim: {
    id: 'claim:0x81bb9d74af8d997b30770c964d2264e2430e4368e47a1586c62ace01e29c0d72', kind: 'claim',
    origin: hop('lasna', '0xd1c06f664f00cac463395740c5afd05b898a2956f1e3689291d858f16e091653', 1796206070),
    reactive: hop('lasna', '0xf3cdce4309ac085e26f168c9b82594865f4f6628809218b53f470cb9cea76fb0', 1796206071),
    callback: hop('base', '0x81bb9d74af8d997b30770c964d2264e2430e4368e47a1586c62ace01e29c0d72', 1796206073),
  },
  payout: {
    id: 'payout:' + basePayout.hash, kind: 'payout',
    origin: hop('lasna', '0x0874cc3fd708611bd35f7735c9f08864911218441dca9a1eda7b3cf6bee1037c', 1796206180),
    reactive: hop('lasna', '0x737df50d8e5713d23176badfeab00cc8cbd9804333cfd2b03867421b004d1d2c', 1796206181),
    callback: basePayout,
  },
  satellite: {
    id: 'satellite:0x0d9e70d7bcafd3e7339c7e15fc9d606818af4376211dca6b90734ad9837300d4', kind: 'satellite',
    origin: basePayout,
    reactive: hop('lasna', '0xace4f13a5f0bed7c9ec7f03d91044128daf283fce959bd2286b4a3058dbe0681', 1796206182),
    callback: hop('unichain', '0x0d9e70d7bcafd3e7339c7e15fc9d606818af4376211dca6b90734ad9837300d4', 1796206185),
  },
} satisfies Record<LoopKind, LoopTrace>;

