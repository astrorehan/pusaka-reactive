import { createConfig, http } from 'wagmi';
import { injected } from 'wagmi/connectors';
import { networks } from './chains';

export const walletConfig = createConfig({
  chains: [networks.base.chain, networks.unichain.chain],
  connectors: [injected()],
  transports: {
    [networks.base.chain.id]: http(networks.base.rpc),
    [networks.unichain.chain.id]: http(networks.unichain.rpc),
  },
});
