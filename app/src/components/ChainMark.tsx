import { useId } from 'react';
import { networks } from '../lib/pusaka/chains';
import type { Network } from '../lib/pusaka/types';
import './chain-mark.css';

interface MarkProps {
  size?: number;
  className?: string;
}

/** Official Base network symbol (#0052FF circle with left-to-center horizontal channel). */
export function BaseMark({ size = 20, className }: MarkProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 111 111"
      fill="none"
      aria-hidden
    >
      <path
        d="M54.921 110.034C85.359 110.034 110.034 85.402 110.034 55.017C110.034 24.6319 85.359 0 54.921 0C26.0432 0 2.35281 22.1714 0 50.3923H72.8467V59.6416H0C2.35281 87.8625 26.0432 110.034 54.921 110.034Z"
        fill="#0052FF"
      />
    </svg>
  );
}

/** Official Unichain mark (extracted from public/brand/unichain-lockup.svg). */
export function UnichainMark({ size = 20, className }: MarkProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 244 244"
      fill="none"
      aria-hidden
    >
      <path
        d="M244 119.679C177.872 119.679 124.321 66.0743 124.321 0H119.679V119.679H0V124.321C66.1283 124.321 119.679 177.926 119.679 244H124.321V124.321H244V119.679Z"
        fill="#F50DB4"
      />
    </svg>
  );
}

/** Official Reactive Network ring + lightning emblem (extracted from public/brand/reactive-logotype-dark.svg). */
export function ReactiveMark({ size = 20, className, boltFill = 'currentColor' }: MarkProps & { boltFill?: string }) {
  const gradientId = useId();
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop stopColor="#62D0FF" />
          <stop offset="0.5" stopColor="#3C2EFF" />
          <stop offset="1" stopColor="#CBB5FF" />
        </linearGradient>
      </defs>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M16 32C24.8366 32 32 24.8366 32 16C32 7.16344 24.8366 0 16 0C7.16344 0 0 7.16344 0 16C0 24.8366 7.16344 32 16 32ZM16 28C22.6274 28 28 22.6274 28 16C28 9.37258 22.6274 4 16 4C9.37258 4 4 9.37258 4 16C4 22.6274 9.37258 28 16 28Z"
        fill={`url(#${gradientId})`}
      />
      <path d="M7 17L17 7V15H25L15 25V17H7Z" fill={boltFill} />
    </svg>
  );
}

/** Clean official Ethereum diamond glyph for native ETH amounts. */
export function EthMark({ size = 18, className }: MarkProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
    >
      <path d="M12 2L5.5 12.2L12 16L18.5 12.2L12 2Z" fill="#627EEA" fillOpacity="0.92" />
      <path d="M12 2V16L18.5 12.2L12 2Z" fill="#8FA8FF" />
      <path d="M12 17.5L5.5 13.7L12 22L18.5 13.7L12 17.5Z" fill="#627EEA" />
      <path d="M12 17.5V22L18.5 13.7L12 17.5Z" fill="#A6BCFF" />
    </svg>
  );
}

export function ChainGlyph({ chain, size = 20, boltFill }: { chain: Network; size?: number; boltFill?: string }) {
  if (chain === 'base') return <BaseMark size={size} />;
  if (chain === 'unichain') return <UnichainMark size={size} />;
  return <ReactiveMark size={size} boltFill={boltFill} />;
}

export function ChainBadge({ chain, size = 'md' }: { chain: Network; size?: 'sm' | 'md' | 'lg' }) {
  const glyphSize = size === 'sm' ? 14 : size === 'lg' ? 24 : 20;
  return (
    <span className={`cm-badge cm-badge--${size}`} data-chain={chain} aria-hidden>
      <ChainGlyph chain={chain} size={glyphSize} boltFill={chain === 'lasna' ? 'var(--cm-reactive-bolt)' : undefined} />
    </span>
  );
}

export function ChainPill({ chain, label, dark = false }: { chain: Network; label?: string; dark?: boolean }) {
  return (
    <span className={`cm-pill${dark ? ' cm-pill--dark' : ''}`} data-chain={chain}>
      <ChainGlyph chain={chain} size={15} boltFill={dark ? '#fff8ec' : 'var(--cm-reactive-bolt)'} />
      <span>{label ?? networks[chain].label}</span>
    </span>
  );
}

export function EthPill({ amount, dark = false }: { amount: string; dark?: boolean }) {
  return (
    <span className={`cm-pill cm-pill--eth${dark ? ' cm-pill--dark' : ''}`}>
      <EthMark size={15} />
      <span className="num">{amount}</span>
    </span>
  );
}
