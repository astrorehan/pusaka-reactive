import { formatEther } from 'viem';

export function shortAddress(value: string, start = 6, end = 4) {
  return value.length > start + end ? `${value.slice(0, start)}…${value.slice(-end)}` : value;
}

export function sharePercent(share: bigint, total: bigint) {
  if (total <= 0n) return '0';
  const hundredths = (share * 10_000n + total / 2n) / total;
  return (Number(hundredths) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export function formatEth(value: bigint) {
  const [whole, fraction = ''] = formatEther(value).split('.');
  if (fraction.length <= 6) return fraction ? `${whole}.${fraction} ETH` : `${whole} ETH`;
  return value > 0n && value < 1_000_000_000_000n ? '< 0.000001 ETH' : `≈ ${whole}.${fraction.slice(0, 6)} ETH`;
}

/** A short ETH amount for headlines, e.g. `≈ 0.0267 ETH`; pair it with the exact amount in a title. */
export function formatEthShort(value: bigint, digits = 4) {
  const exact = formatEther(value);
  const [whole, fraction = ''] = exact.split('.');
  if (fraction.length <= digits) return fraction ? `${whole}.${fraction} ETH` : `${whole} ETH`;
  const amount = Number(exact);
  const smallest = 10 ** -digits;
  if (amount > 0 && amount < smallest) return `< ${smallest.toFixed(digits)} ETH`;
  return `≈ ${amount.toLocaleString('en-US', { maximumFractionDigits: digits })} ETH`;
}

export function heirColor(index: number) {
  return `var(--heir-${(index % 5) + 1})`;
}
