// What keeps a plan waiting, as two short lists anyone can check against. The precise rule (which events Reactive
// listens to) follows as a technical note, so the plain lists never hide the substance.
import { Check, X } from 'lucide-react';
import './proof-of-life.css';

export const PROOF_TECH = 'Why: Reactive Network listens for Transfer events from the WETH and USDC contracts recorded for the plan, and for the plan’s own deposit, fee and check-in events, on Base Sepolia and Unichain Sepolia. Sending plain ETH emits no event, so nothing can see it.';

export function ProofOfLife({ owner = true, tech = false }: { owner?: boolean; tech?: boolean }) {
  const wallet = owner ? 'your wallet' : 'the owner’s wallet';
  const counts = [
    `Pressing Check in (“I’m still here”) on Base or Unichain`,
    `Sending or swapping WETH or USDC from ${wallet}`,
    'Adding money or fees to either vault',
  ];
  const ignored = [
    'Sending plain ETH',
    owner ? 'Money someone else sends you' : 'Money someone else sends the owner',
  ];
  return (
    <div className="pol">
      <div>
        <p className="pol__title">Counts as a sign of life</p>
        <ul className="pol__list pol__list--yes">{counts.map((line) => <li key={line}><Check aria-hidden />{line}</li>)}</ul>
      </div>
      <div>
        <p className="pol__title">Doesn’t count</p>
        <ul className="pol__list pol__list--no">{ignored.map((line) => <li key={line}><X aria-hidden />{line}</li>)}</ul>
      </div>
      {tech && <p className="pol__tech">{PROOF_TECH}</p>}
    </div>
  );
}
