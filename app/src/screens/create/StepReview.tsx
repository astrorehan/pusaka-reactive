import { ArrowUpRight } from 'lucide-react';
import type { Hash } from 'viem';
import { Button } from '../../components/Button';
import { transactionUrl } from '../../lib/pusaka/chains';
import { availableShares, bequestAmount, parseFunding, WAD } from '../../lib/pusaka/math';
import { formatEth, sharePercent, shortAddress } from '../../lib/format';
import { Field } from './Field';
import { ShareBar } from './ShareBar';
import { bequestShare, periodText, type Draft, type Resolved, type Step } from './model';

interface Props {
  draft: Draft;
  resolved: Resolved;
  demo: boolean;
  busy: boolean;
  rulesLocked: boolean;
  hash: Hash | null;
  /** ETH added to the registration for Base callback fees; null while loading or in demo mode. */
  feeReserve: bigint | null;
  fundingError?: string;
  onAmount(value: string): void;
  onEdit(step: Step): void;
}

export function StepReview({
  draft, resolved, demo, busy, rulesLocked, hash, feeReserve, fundingError, onAmount, onEdit,
}: Props) {
  if (hash) {
    return (
      <section className="pw-card" aria-live="polite">
        <h2 tabIndex={-1}>Registration submitted</h2>
        <p>Once it’s confirmed on Base Sepolia, you can open your plan.{draft.useSatellite && ' Reactive then creates your Unichain vault.'}</p>
        <a className="pw-link" href={transactionUrl('base', hash)} target="_blank" rel="noreferrer">View registration transaction <ArrowUpRight size={16} aria-hidden /></a>
      </section>
    );
  }

  const amount = parseFunding(draft.funding);
  const bequest = bequestShare(draft.bequest);
  const fixedFaraid = draft.mode === 'faraid' && resolved.heirs.some(({ relation }) => relation === 'brother' || relation === 'sister');
  return (
    <>
      <section className="pw-card pw-review-shares" aria-labelledby="review-shares">
        <header className="pw-card-heading">
          <h2 id="review-shares" tabIndex={-1}>What each heir can receive</h2>
          <Button type="button" variant="secondary" disabled={rulesLocked} onClick={() => onEdit(1)}>Edit heirs</Button>
        </header>
        <ShareBar heirs={resolved.heirs} total={resolved.total}
          amounts={amount === null ? undefined : availableShares(amount, resolved.heirs, bequest ?? undefined)} showAddress />
        {draft.bequest && bequest !== null && <dl className="pw-details">
          <div>
            <dt>Bequest to <span className="mono" title={draft.bequest.address}>{shortAddress(draft.bequest.address)}</span></dt>
            <dd>{amount !== null ? formatEth(bequestAmount(amount, bequest)) : `${sharePercent(bequest, WAD)}%`}</dd>
          </div>
        </dl>}
        <p className="pw-fine">Amounts reflect the initial Base Sepolia deposit. The same split applies to any linked vault.</p>
        {fixedFaraid && !demo && <p className="pw-fine">When siblings inherit, the app saves the calculated faraid shares as fixed percentages.</p>}
      </section>
      <section className="pw-card" aria-labelledby="review-timing">
        <header className="pw-card-heading">
          <div>
            <h2 id="review-timing">Timing and contacts</h2>
            <p>A claim opens after <strong>{periodText(draft.wait, draft.waitUnit)}</strong> of inactivity or two contact confirmations. Payout follows a <strong>{periodText(draft.review, draft.reviewUnit)}</strong> review period.</p>
          </div>
          <Button type="button" variant="secondary" disabled={rulesLocked} onClick={() => onEdit(2)}>Edit timing</Button>
        </header>
        <dl className="pw-details" aria-label="Trusted contacts">
          {draft.witnesses.map((address, index) => <div key={index}><dt>Contact {index + 1}</dt><dd className="mono" title={address}>{shortAddress(address)}</dd></div>)}
        </dl>
      </section>
      <section className="pw-card" aria-labelledby="review-funding">
        <h2 id="review-funding">Fund your plan</h2>
        <Field fkey="funding" label="Initial funding on Base Sepolia" value={draft.funding} onValue={onAmount} suffix="ETH"
          inputMode="decimal" placeholder="0.01" error={fundingError} disabled={busy} />
        {demo ? <p className="pw-fine">Demo funds are simulated.</p> : <>
          <p className="pw-fine">
            The transaction also adds {feeReserve === null ? 'a small amount' : <strong className="num">{formatEth(feeReserve)}</strong>} to
            the plan’s Base fee reserve, so Reactive’s callbacks are prepaid from the start. Your wallet shows the total and the network fee before you sign.
          </p>
          <p className="pw-fine">
            WETH and USDC can stay in your wallet: after registration, approve them on the plan page and the payout collects them.
            {draft.useSatellite && ' The Unichain vault’s address is fixed by this transaction, so you can fund it right away.'}
          </p>
          <p className="pw-fine">Addresses and shares are public on-chain. Names stay in this browser.</p>
        </>}
      </section>
    </>
  );
}
