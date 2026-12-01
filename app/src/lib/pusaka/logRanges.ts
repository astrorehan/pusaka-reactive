import type { Network } from './types';

const BLOCK_WINDOW: Record<Network, bigint> = { base: 3_600n, unichain: 3_600n, lasna: 3_600n };
const LOG_BATCH = 1_200n;

export function logRanges(chain: Network, tip: bigint, start = tip > BLOCK_WINDOW[chain] ? tip - BLOCK_WINDOW[chain] : 0n) {
  const pages: { fromBlock: bigint; toBlock: bigint }[] = [];
  for (let from = start; from <= tip; from += LOG_BATCH) {
    const end = from + LOG_BATCH - 1n;
    pages.push({ fromBlock: from, toBlock: end < tip ? end : tip });
  }
  return pages;
}
