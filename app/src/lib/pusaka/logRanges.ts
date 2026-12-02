import type { Network } from './types';

const BLOCK_WINDOW: Record<Network, bigint> = { base: 3_600n, unichain: 3_600n, lasna: 3_600n };
// The public destination RPCs enforce different maximum ranges for eth_getLogs.
const LOG_BATCH: Record<Network, bigint> = { base: 200n, unichain: 1_000n, lasna: 1_200n };

export function logRanges(chain: Network, tip: bigint, start = tip > BLOCK_WINDOW[chain] ? tip - BLOCK_WINDOW[chain] : 0n) {
  const pages: { fromBlock: bigint; toBlock: bigint }[] = [];
  const batch = LOG_BATCH[chain];
  for (let from = start; from <= tip; from += batch) {
    const end = from + batch - 1n;
    pages.push({ fromBlock: from, toBlock: end < tip ? end : tip });
  }
  return pages;
}
