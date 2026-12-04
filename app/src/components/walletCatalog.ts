// Browser wallets Pusaka knows by name. An installed wallet announces itself (EIP-6963) with its own name and icon;
// this list matches an announcement by its rdns, gives older wallets that only inject window.ethereum a name and an
// icon, and lists wallets to install. Icons: web3icons (MIT), app-tile style.
import type { Connector } from 'wagmi';
import coinbase from '../assets/wallets/coinbase.svg';
import metamask from '../assets/wallets/metamask.svg';
import okx from '../assets/wallets/okx.svg';
import phantom from '../assets/wallets/phantom.svg';
import rabby from '../assets/wallets/rabby.svg';
import rainbow from '../assets/wallets/rainbow.svg';
import trust from '../assets/wallets/trust.svg';
import zerion from '../assets/wallets/zerion.svg';

export interface KnownWallet {
  name: string;
  /** EIP-6963 reverse-DNS ids the wallet announces itself with */
  rdns: readonly string[];
  icon: string;
  url: string;
  /** the flag the wallet sets on an injected window.ethereum */
  flag: string;
  /** suggested to people with no wallet: it adds the test networks Pusaka uses */
  suggest?: boolean;
}

export const KNOWN_WALLETS: readonly KnownWallet[] = [
  { name: 'MetaMask', rdns: ['io.metamask', 'io.metamask.flask'], icon: metamask, url: 'https://metamask.io/download', flag: 'isMetaMask', suggest: true },
  { name: 'Rabby', rdns: ['io.rabby'], icon: rabby, url: 'https://rabby.io/', flag: 'isRabby', suggest: true },
  { name: 'Coinbase Wallet', rdns: ['com.coinbase.wallet'], icon: coinbase, url: 'https://www.coinbase.com/wallet/downloads', flag: 'isCoinbaseWallet', suggest: true },
  { name: 'OKX Wallet', rdns: ['com.okex.wallet'], icon: okx, url: 'https://web3.okx.com/download', flag: 'isOkxWallet', suggest: true },
  { name: 'Phantom', rdns: ['app.phantom'], icon: phantom, url: 'https://phantom.com/download', flag: 'isPhantom' },
  { name: 'Rainbow', rdns: ['me.rainbow'], icon: rainbow, url: 'https://rainbow.me/download', flag: 'isRainbow' },
  { name: 'Trust Wallet', rdns: ['com.trustwallet.app'], icon: trust, url: 'https://trustwallet.com/download', flag: 'isTrust' },
  { name: 'Zerion', rdns: ['io.zerion.wallet'], icon: zerion, url: 'https://zerion.io/download', flag: 'isZerion' },
];

export function knownWallet(rdns: string) {
  return KNOWN_WALLETS.find((wallet) => wallet.rdns.includes(rdns));
}

/** Names an older wallet that injects window.ethereum without announcing itself. Many set isMetaMask too, so it goes last. */
export function injectedWallet(): KnownWallet | null | undefined {
  if (typeof window === 'undefined') return undefined;
  const provider = (window as Window & { ethereum?: Record<string, unknown> }).ethereum;
  if (!provider) return undefined;
  const order = [...KNOWN_WALLETS.filter(({ flag }) => flag !== 'isMetaMask'), KNOWN_WALLETS[0]];
  return order.find(({ flag }) => provider[flag] === true) ?? null;
}

/** The icon to show: a known wallet's bundled tile, else the wallet's own announced icon, inset on a plain tile. */
export function walletLook(connector?: Connector | null) {
  if (!connector) return { icon: undefined, inset: false };
  const known = connector.id === 'injected' ? injectedWallet() : knownWallet(connector.id);
  if (known) return { icon: known.icon, inset: false };
  return { icon: connector.icon, inset: true };
}

/** The wallet's own name; a wallet that only injects window.ethereum is named from its flags. */
export function walletName(connector?: Connector | null) {
  if (!connector) return 'Your wallet';
  if (connector.id !== 'injected') return connector.name;
  return injectedWallet()?.name ?? 'Browser wallet';
}
