// "Set it once. It keeps watching.": what the plan does without the owner, and "If something stalls": the ways
// a plan still reaches the heirs when automation does not. Every line here maps to behaviour in the contracts.
import { Activity, Hand, KeyRound, Layers, LifeBuoy, RefreshCw, Timer, Unlock, Users, Wallet } from 'lucide-react';
import { SplitWords } from './motion';
import { useInView } from './useInView';
import './capabilities.css';

const TITLE = 'Set it once. It keeps watching.';
const STALL_TITLE = 'If something stalls.';

const CRON = [
  { when: 'More than 8 h away', every: 'about every 3 h', name: 'Cron10000' },
  { when: 'Within 8 h', every: 'about every 18 min', name: 'Cron1000' },
  { when: 'Within 20 min', every: 'about every 2 min', name: 'Cron100' },
];

const PROOFS = [
  'An outgoing WETH or USDC transfer from your wallet on Base or Unichain',
  'A deposit into either vault',
  'A check-in on either chain',
  'A fee top-up for either vault',
];

export function SetAndForget() {
  const [ref, seen] = useInView<HTMLElement>(0.08);
  return (
    <section ref={ref} className="lp-section cap" aria-labelledby="cap-title">
      <header className="lp-head">
        <h2 id="cap-title" className="lp-h2" aria-label={TITLE}><SplitWords text={TITLE} seen={seen} /></h2>
        <p className={`lp-sub fade-up${seen ? ' is-seen' : ''}`} style={{ animationDelay: '360ms' }}>
          You set the plan up once on Base. After that, Reactive watches both chains and moves each step forward with callbacks.
        </p>
      </header>
      <ul className="cap-grid">
        <li className={`cap-card rise-in${seen ? ' is-seen' : ''}`} style={{ animationDelay: '420ms' }}>
          <span className="cap-card__icon" aria-hidden><Layers /></span>
          <h3>One transaction, two chains</h3>
          <p>
            Creating the plan on Base also fixes the address of your Unichain vault before it exists. Reactive then creates
            that vault on Unichain with the same split.
          </p>
          <p>Funds sent to the address early are kept. A vault with a different split can never take that address.</p>
        </li>
        <li className={`cap-card rise-in${seen ? ' is-seen' : ''}`} style={{ animationDelay: '500ms' }}>
          <span className="cap-card__icon" aria-hidden><Wallet /></span>
          <h3>Tokens can stay in your wallet</h3>
          <p>
            Approve WETH or USDC to the vault and keep using it. At payout the vault collects the smaller of your allowance
            and your balance, then splits it.
          </p>
          <p>If you revoke the allowance, the payout still goes ahead with what the vault holds. Native ETH has to be deposited.</p>
        </li>
        <li className={`cap-card rise-in${seen ? ' is-seen' : ''}`} style={{ animationDelay: '580ms' }}>
          <span className="cap-card__icon" aria-hidden><Activity /></span>
          <h3>Everyday activity is proof of life</h3>
          <p>These restart the waiting time:</p>
          <ul className="cap-list">
            {PROOFS.map((p) => <li key={p}>{p}</li>)}
          </ul>
          <p>Only these count. Other transactions, other tokens and plain ETH sends do not.</p>
        </li>
        <li className={`cap-card rise-in${seen ? ' is-seen' : ''}`} style={{ animationDelay: '660ms' }}>
          <span className="cap-card__icon" aria-hidden><Timer /></span>
          <h3>Checks speed up near a deadline</h3>
          <p>Reactive uses one schedule at a time and picks it by how far away the next deadline is.</p>
          <ol className="cap-cron">
            {CRON.map((c) => (
              <li key={c.name}>
                <span className="cap-cron__when">{c.when}</span>
                <span className="cap-cron__every">{c.every}</span>
              </li>
            ))}
          </ol>
          <p>Every idle tick costs a fee, so a plan with months to go mostly runs on the slowest, cheapest schedule.</p>
        </li>
      </ul>
    </section>
  );
}

const FALLBACKS = [
  { icon: Hand, title: 'A review period', line: 'When a claim opens, you have a review period. A check-in during it cancels the claim.' },
  { icon: Users, title: 'Trusted contacts', line: 'Two of your three trusted contacts can open a claim early. The review period still applies.' },
  { icon: Unlock, title: 'Public calls', line: 'If automation stalls, anyone can call triggerPublic() after the waiting time and finalizePublic() after review. Early or repeated calls change nothing.' },
  { icon: KeyRound, title: 'Manual vault', line: 'You can create the Unichain vault yourself with the same split. It lands at the same address.' },
  { icon: RefreshCw, title: 'Repair', line: 'If a Reactive subscription fails, anyone can call repairSubscriptions for the plan.' },
  { icon: LifeBuoy, title: 'Failed transfers', line: 'If a transfer to an heir fails, the vault records it and the heir can withdraw it later.' },
];

export function StallFallbacks() {
  const [ref, seen] = useInView<HTMLElement>(0.08);
  return (
    <section ref={ref} className="lp-section stall" aria-labelledby="stall-title">
      <header className="lp-head">
        <h2 id="stall-title" className="lp-h2" aria-label={STALL_TITLE}><SplitWords text={STALL_TITLE} seen={seen} /></h2>
        <p className={`lp-sub fade-up${seen ? ' is-seen' : ''}`} style={{ animationDelay: '300ms' }}>
          Reactive runs the plan. These paths still work when a callback is late, a subscription drops or a transfer fails.
        </p>
      </header>
      <ul className={`stall-grid fade-up${seen ? ' is-seen' : ''}`} style={{ animationDelay: '380ms' }}>
        {FALLBACKS.map(({ icon: Icon, title, line }) => (
          <li key={title} className="stall-item">
            <span className="stall-item__icon" aria-hidden><Icon /></span>
            <div><h3>{title}</h3><p>{line}</p></div>
          </li>
        ))}
      </ul>
    </section>
  );
}
