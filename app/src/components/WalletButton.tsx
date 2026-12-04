import { useId, useRef, useState } from 'react';
import { ChevronDown, Unplug, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useConnection, useDisconnect } from 'wagmi';
import { shortAddress } from '../lib/format';
import { Button } from './Button';
import { CopyButton } from './CopyButton';
import { Popover } from './Popover';
import { useMedia } from './useMedia';
import { WalletChoices, WalletIcon } from './WalletChoices';
import { walletName } from './walletCatalog';
import './wallet.css';

export function WalletButton({ pill = false, profile = false, planLink = '/plan', direction = 'down' }: {
  pill?: boolean;
  profile?: boolean;
  planLink?: string;
  direction?: 'up' | 'down';
}) {
  const { address, chain, chainId, connector, status } = useConnection();
  const disconnect = useDisconnect();
  const narrow = useMedia('(max-width: 479.98px)');
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const chainName = chain?.name ?? (chainId ? `Chain ${chainId}` : 'Chain unavailable');
  const label = address ? 'Show connected wallet' : 'Connect wallet';
  const triggerProps = {
    ref: trigger,
    'aria-controls': id,
    'aria-expanded': open,
    onClick: () => setOpen(!open),
  };

  return (
    <div className={profile ? 'wallet wallet--profile' : 'wallet'}>
      {profile ? (
        <button type="button" className="wallet-profile" {...triggerProps}
          aria-label={address ? `${label}, ${shortAddress(address)}, ${chainName}` : label} title={label}>
          <span className="wallet-profile__icon">{address ? <WalletIcon connector={connector} size={38} /> : <Wallet size={19} aria-hidden />}</span>
          <span className="wallet-profile__text">
            <strong className={address ? 'mono' : undefined}>{address ? shortAddress(address) : 'Personal wallet'}</strong>
            <small>{address ? chainName : status === 'connecting' ? 'Connecting…' : 'Not connected'}</small>
          </span>
          <ChevronDown className="wallet-profile__chevron" size={15} aria-hidden />
        </button>
      ) : (
        <Button type="button" variant="secondary"
          className={`wallet-btn${address ? ' wallet-btn--on' : ''}${pill ? ' pill-fx' : ''}`}
          icon={address ? <WalletIcon connector={connector} size={20} /> : <Wallet />} aria-label={label} {...triggerProps}>
          {address ? <span className="mono">{narrow ? `…${address.slice(-4)}` : shortAddress(address)}</span> : narrow ? 'Connect' : 'Connect wallet'}
        </Button>
      )}
      <Popover id={id} open={open} onClose={() => setOpen(false)} anchorRef={trigger} align={profile ? 'start' : 'end'} label="Wallet"
        className={`wallet-popover${direction === 'up' ? ' wallet-popover--up' : ''}`}>
        {address ? (
          <div className="wallet-panel">
            <div className="wallet-panel__head">
              <WalletIcon connector={connector} size={40} />
              <span>
                <strong>{walletName(connector)}</strong>
                <small><span className="wallet-panel__dot" aria-hidden />{chainName}</small>
              </span>
            </div>
            <div className="wallet-panel__addr">
              <span className="mono" title={address}>{shortAddress(address, 12, 8)}</span>
              <CopyButton value={address} label="Copy your wallet address" />
            </div>
            <Link className="wallet-panel__plan" to={planLink} onClick={() => setOpen(false)}>Find my plan</Link>
            <Button type="button" variant="secondary" block icon={<Unplug />}
              onClick={() => { disconnect.mutate(); setOpen(false); }}>Disconnect</Button>
          </div>
        ) : <WalletChoices />}
      </Popover>
    </div>
  );
}
