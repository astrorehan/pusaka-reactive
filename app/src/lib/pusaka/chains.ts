import { createPublicClient, defineChain, getAddress, http, isAddress, zeroAddress, type Address, type Hash } from 'viem';
import { baseSepolia, unichainSepolia } from 'viem/chains';
import type { Network } from './types';

const lasna = defineChain({
  id: 5_318_007,
  name: 'Reactive Lasna',
  nativeCurrency: { name: 'Lasna REACT', symbol: 'lREACT', decimals: 18 },
  rpcUrls: { default: { http: ['https://lasna-rpc.rnk.dev/'] } },
  blockExplorers: { default: { name: 'Reactscan', url: 'https://lasna.reactscan.net' } },
  testnet: true,
});

export const networks = {
  base: { chain: baseSepolia, explorer: 'https://sepolia.basescan.org', label: 'Base Sepolia', rpc: import.meta.env.VITE_BASE_RPC_URL },
  unichain: { chain: unichainSepolia, explorer: 'https://unichain-sepolia.blockscout.com', label: 'Unichain Sepolia', rpc: import.meta.env.VITE_UNICHAIN_RPC_URL },
  lasna: { chain: lasna, explorer: 'https://lasna.reactscan.net', label: 'Reactive Lasna', rpc: import.meta.env.VITE_LASNA_RPC_URL },
} as const;

export const clients = {
  base: createPublicClient({ chain: baseSepolia, transport: http(networks.base.rpc) }),
  unichain: createPublicClient({ chain: unichainSepolia, transport: http(networks.unichain.rpc) }),
  lasna: createPublicClient({ chain: lasna, transport: http(networks.lasna.rpc) }),
};

export const callbackProxies = {
  base: '0x476F44b11F5C942c58f4c8E3d0300E5710743585',
  unichain: '0x775c9B990ADe401060B78D0e98684eEf8d2466C1',
} as const satisfies Record<'base' | 'unichain', Address>;

export function addressFrom(value: string | undefined): Address | null {
  const clean = value?.trim();
  return clean && isAddress(clean) && clean.toLowerCase() !== zeroAddress ? getAddress(clean) : null;
}

export const registry = addressFrom(import.meta.env.VITE_REGISTRY_ADDRESS);
export const satelliteFactory = addressFrom(import.meta.env.VITE_SATELLITE_FACTORY_ADDRESS);
export const reactiveContract = addressFrom(import.meta.env.VITE_REACTIVE_ADDRESS);
export const demoDefault = import.meta.env.VITE_DEMO === '1' || !registry;

export function transactionUrl(network: Network, hash: Hash) {
  return `${networks[network].explorer}/tx/${hash}`;
}

export function addressUrl(network: Network, address: Address) {
  return `${networks[network].explorer}/address/${address}`;
}
