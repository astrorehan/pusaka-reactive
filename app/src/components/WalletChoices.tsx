import { Wallet } from 'lucide-react';
import { useConnect, useConnectors } from 'wagmi';
import { Button } from './Button';

export function WalletChoices() {
  const connectors = useConnectors();
  const connection = useConnect();
  const announced = connectors.filter(({ id }) => id !== 'injected');
  const options = announced.length ? announced : connectors;
  return (
    <div className="wallet-panel">
      {options.map((connector) => (
        <Button key={connector.uid} type="button" variant="secondary" block icon={<Wallet />}
          loading={connection.isPending && connection.variables?.connector === connector}
          disabled={connection.isPending} onClick={() => connection.mutate({ connector })}>
          {connector.id === 'injected' ? 'Browser wallet' : connector.name}
        </Button>
      ))}
      <p className="muted wallet-panel__help">Use an injected wallet such as MetaMask or Rabby.</p>
      {connection.isError && <p role="alert" className="wallet-panel__help">Couldn’t connect. Check that your wallet is installed and unlocked, then try again.</p>}
    </div>
  );
}
