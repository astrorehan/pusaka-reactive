import { ArrowUpRight, Check, ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Address, Hash } from 'viem';
import { CopyButton } from '../../components/CopyButton';
import { shortAddress } from '../../lib/format';
import { addressUrl, transactionUrl } from '../../lib/pusaka/chains';
import type { Network } from '../../lib/pusaka/types';
import type { SavedAction } from './ActionSheet';

export function TxLink({ network, hash, children }: { network: Network; hash: Hash; children: ReactNode }) {
  return (
    <a className="pn-external" href={transactionUrl(network, hash)} target="_blank" rel="noreferrer">
      {children}<ArrowUpRight size={14} aria-hidden />
    </a>
  );
}

export function AddressLabel({ address, chain, demo, label }: { address: Address; chain: Network; demo: boolean; label: string }) {
  return (
    <div className="pn-address">
      {demo ? <span className="mono" title={address}>{shortAddress(address)}</span> : (
        <a className="pn-external mono" href={addressUrl(chain, address)} title={address} target="_blank" rel="noreferrer">
          {shortAddress(address)}<ArrowUpRight size={14} aria-hidden />
        </a>
      )}
      <CopyButton size="sm" value={address} label={label} />
    </div>
  );
}

export function ActionResult({ message }: { message: SavedAction }) {
  return (
    <div className="pn-success" role="status">
      <p><Check size={18} aria-hidden /> {message.label}</p>
      {message.hash && <TxLink network={message.network} hash={message.hash}>View transaction</TxLink>}
    </div>
  );
}

export function Disclosure({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <details className="pn-disclosure">
      <summary>{summary}<ChevronDown size={16} aria-hidden /></summary>
      {children}
    </details>
  );
}
