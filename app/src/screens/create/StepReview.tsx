import { ArrowUpRight } from 'lucide-react';
import type { Address, Hash } from 'viem';
import { Button } from '../../components/Button';
import { WalletChoices } from '../../components/WalletChoices';
import { transactionUrl } from '../../lib/pusaka/chains';
import { availableShares, parseFunding } from '../../lib/pusaka/math';
import { formatEth, shortAddress } from '../../lib/format';
import { Field } from './Field';
import { Notice, Waiting } from './Bits';
import { ShareBar } from './ShareBar';
import { periodText, type Draft, type Resolved, type Step } from './model';

interface Props {
  draft: Draft;
  resolved: Resolved;
  demo: boolean;
  account: Address | undefined;
  busy: boolean;
  hash: Hash | null;
  vaultHash: Hash | null;
  error: string | null;
  fundingError?: string;
  onAmount(value: string): void;
  onEdit(step: Step): void;
  onSubmit(): void;
}

export function StepReview({ draft, resolved, demo, account, busy, hash, vaultHash, error, fundingError, onAmount, onEdit, onSubmit }: Props) {
  if (hash) {
    return (
      <div className="cr-stack" aria-live="polite">
        <section className="cr-card cr-stack">
          <h2 className="cr-card__title">Registration submitted</h2>
          <p>Once it’s confirmed on Base Sepolia, you can open your plan.</p>
          <a className="cr-tx-link" href={transactionUrl('base', hash)} target="_blank" rel="noreferrer">View registration transaction <ArrowUpRight size={16} aria-hidden /></a>
        </section>
        {error && <div role="alert"><Notice tone="danger">{error}</Notice></div>}
        {busy ? <Waiting text="Waiting for Base Sepolia…" /> : <Button type="button" size="lg" block onClick={onSubmit}>Check confirmation</Button>}
      </div>
    );
  }

  const amount = parseFunding(draft.funding);
  const fixedFaraid = draft.mode === 'faraid' && resolved.heirs.some(({ relation }) => relation === 'brother' || relation === 'sister');
  return (
    <form className="cr-stack" noValidate onSubmit={(event) => { event.preventDefault(); onSubmit(); }}>
      <section className="cr-card">
        <div className="cr-card__head">
          <h2 className="cr-card__title">What each heir can receive</h2>
          <button type="button" className="cr-link" disabled={busy || !!vaultHash} onClick={() => onEdit(1)}>Edit heirs</button>
        </div>
        <ShareBar heirs={resolved.heirs} total={resolved.total} amounts={amount === null ? null : availableShares(amount, resolved.heirs)} showAddress />
        <p className="cr-small muted">Amounts reflect the initial Base Sepolia deposit. The percentages also apply to any linked vault.</p>
        {fixedFaraid && !demo && <p className="cr-small muted">When siblings inherit, the app saves the calculated faraid shares as fixed percentages.</p>}
      </section>
      <section className="cr-card">
        <div className="cr-card__head">
          <h2 className="cr-card__title">Timing and contacts</h2>
          <button type="button" className="cr-link" disabled={busy || !!vaultHash} onClick={() => onEdit(2)}>Edit timing</button>
        </div>
        <p>A claim opens after <strong>{periodText(draft.wait, draft.waitUnit)}</strong> of inactivity or two contact confirmations.</p>
        <p>Payout follows a <strong>{periodText(draft.review, draft.reviewUnit)}</strong> review period.</p>
        <ul className="cr-review-contacts" aria-label="Trusted contacts">
          {draft.witnesses.map((address, index) => <li key={index}>Contact {index + 1} <span className="mono" title={address}>{shortAddress(address)}</span></li>)}
        </ul>
      </section>
      <section className="cr-card cr-stack">
        <Field fkey="funding" label="Initial funding on Base Sepolia" value={draft.funding} onValue={onAmount} suffix="ETH"
          inputMode="decimal" placeholder="0.01" error={fundingError} disabled={busy} />
        <p className="cr-small muted">
          {amount !== null && <>Initial deposit {formatEth(amount)}. </>}
          {demo ? 'Demo funds are simulated.' : 'Your wallet shows the network fee before you sign.'}
        </p>
        {draft.useSatellite && <p className="cr-small muted">Fund the linked Unichain Sepolia vault from the plan page after registration.</p>}
        {!demo && <p className="cr-small muted">Set aside ETH for Reactive callback fees on the plan page after registration.</p>}
      </section>
      {vaultHash && (
        <section className="cr-card cr-stack" aria-live="polite">
          <h2 className="cr-card__title">Unichain vault submitted</h2>
          <a className="cr-tx-link" href={transactionUrl('unichain', vaultHash)} target="_blank" rel="noreferrer">View vault transaction <ArrowUpRight size={16} aria-hidden /></a>
        </section>
      )}
      {error && <div role="alert"><Notice tone="danger">{error}</Notice></div>}
      {!demo && !account ? <WalletChoices /> : (
        <Button type="submit" size="lg" block loading={busy}>
          {busy ? vaultHash ? 'Waiting for Unichain Sepolia…' : 'Continue in your wallet…'
            : demo ? 'Create demo plan' : vaultHash ? 'Check vault confirmation' : 'Create and fund plan'}
        </Button>
      )}
    </form>
  );
}
