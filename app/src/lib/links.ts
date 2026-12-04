export const BUILDATHON_URL = 'https://dorahacks.io/hackathon/reactive-omni-buildathon';
export const REPO_URL = 'https://github.com/astrorehan/pusaka-reactive';

/** Plain-language help, with an anchor per question (see HelpScreen). */
export const HELP_PATH = '/help';
export const helpPath = (topic: 'test-mode' | 'wallet' | 'address' | 'proof-of-life' | 'claim' | 'heirs' | 'lost-wallet' | 'reactive' | 'fees' | 'glossary') => `${HELP_PATH}#${topic}`;

/** Base keeps the list of Base Sepolia faucets that hand out free test ETH. */
export const FAUCET_URL = 'https://docs.base.org/base-chain/tools/network-faucets';
export const WALLET_INSTALLS = [
  { name: 'MetaMask', url: 'https://metamask.io/download' },
  { name: 'Rabby', url: 'https://rabby.io/' },
] as const;
