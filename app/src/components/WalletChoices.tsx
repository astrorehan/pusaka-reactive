import { ArrowUpRight, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useConnect, useConnectors, type Connector } from 'wagmi';
import { helpPath } from '../lib/links';
import { Logo } from './Logo';
import { injectedWallet, KNOWN_WALLETS, knownWallet, walletLook, walletName } from './walletCatalog';

/** A wallet's app icon. Known wallets use their bundled tile; any other wallet's own icon sits inset on a plain tile. */
export function WalletIcon({ connector, size = 36 }: { connector?: Connector | null; size?: number }) {
  const { icon, inset } = walletLook(connector);
  return (
    <span className={`wallet-icon${inset ? ' wallet-icon--inset' : ''}`} style={{ width: size, height: size }} aria-hidden>
      {icon ? <img src={icon} alt="" draggable={false} /> : <Wallet />}
    </span>
  );
}

/** Wallets this browser has: those that announced themselves, else the one injected provider, if any. */
function installedWallets(connectors: readonly Connector[]) {
  const announced = connectors.filter(({ id }) => id !== 'injected');
  if (announced.length) return announced;
  const injected = connectors.find(({ id }) => id === 'injected');
  return injected && injectedWallet() !== undefined ? [injected] : [];
}

function installedRdns(installed: readonly Connector[]) {
  return new Set(installed.flatMap((connector) => (
    connector.id === 'injected' ? injectedWallet()?.rdns ?? [] : knownWallet(connector.id)?.rdns ?? [connector.id]
  )));
}

/** Why a connect failed, in the wallet's terms: closed by the person, or a request already open in the wallet. */
function failure(error: Error | null, name: string) {
  let cause: unknown = error;
  while (cause && typeof cause === 'object') {
    const { name: kind, code } = cause as { name?: string; code?: number };
    if (kind === 'UserRejectedRequestError' || code === 4001) return `The request was closed in ${name}. Try again when you’re ready.`;
    if (code === -32002) return `${name} already has a request open. Open the extension to finish it.`;
    cause = (cause as { cause?: unknown }).cause;
  }
  return `Couldn’t reach ${name}. Open it, unlock it, then try again.`;
}

export function WalletChoices() {
  const connectors = useConnectors();
  const connection = useConnect();
  const installed = installedWallets(connectors);
  const have = installedRdns(installed);
  const more = KNOWN_WALLETS.filter(({ suggest, rdns }) => suggest && !rdns.some((id) => have.has(id)));
  const pending = connection.isPending ? connection.variables?.connector : undefined;
  const failed = connection.isError ? connection.variables?.connector : undefined;
  const failedName = walletName(failed && typeof failed === 'object' && 'uid' in failed ? failed : null);

  return (
    <div className="wallet-choices">
      <div className="wallet-choices__head">
        <h2>{installed.length ? 'Connect a wallet' : 'No wallet in this browser'}</h2>
        <p>
          {installed.length
            ? 'Pick the wallet you use. It asks you to approve before anything happens.'
            : 'A wallet is a free browser extension that holds your keys and approves each action. Install one, then reload this page.'}
        </p>
      </div>

      {installed.length > 0 && (
        <section className="wallet-group" aria-label="Installed in this browser">
          <h3 className="wallet-group__label">Installed<span>{installed.length}</span></h3>
          {installed.map((connector) => {
            const busy = pending === connector;
            const name = walletName(connector);
            return (
              <button key={connector.uid} type="button" className="wallet-option wallet-option--installed"
                aria-busy={busy || undefined} onClick={() => connection.mutate({ connector })}>
                <WalletIcon connector={connector} />
                <span className="wallet-option__text">
                  <strong>{name}</strong>
                  <small className={busy ? undefined : 'wallet-option__ready'}>{busy ? `Approve in ${name}…` : 'Detected in this browser'}</small>
                </span>
                {busy
                  ? <span className="wallet-option__wait"><Logo size={20} bloom="loop" /></span>
                  : <span className="wallet-option__tag">Connect</span>}
              </button>
            );
          })}
        </section>
      )}

      {connection.isError && (
        <p role="alert" className="wallet-choices__error">{failure(connection.error, failedName)}</p>
      )}

      {more.length > 0 && (
        <section className="wallet-group" aria-label={installed.length ? 'Other wallets' : 'Get a wallet'}>
          <h3 className="wallet-group__label">{installed.length ? 'Not installed' : 'Get a wallet'}</h3>
          {more.map(({ name, icon, url }) => (
            <a key={name} className="wallet-option" href={url} target="_blank" rel="noreferrer">
              <span className="wallet-icon" style={{ width: 36, height: 36 }} aria-hidden><img src={icon} alt="" draggable={false} /></span>
              <span className="wallet-option__text">
                <strong>{name}</strong>
                <small>Not installed</small>
              </span>
              <span className="wallet-option__get">Install<ArrowUpRight aria-hidden /></span>
            </a>
          ))}
        </section>
      )}

      <p className="wallet-choices__foot">
        New to wallets?{' '}
        <Link to={helpPath('wallet')}>What a wallet is</Link>
        {' · '}
        <Link to="/demo">Try the demo</Link>
      </p>
    </div>
  );
}
