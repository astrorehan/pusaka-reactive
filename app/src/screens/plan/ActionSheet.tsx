import { useId, useState } from 'react';
import { ArrowUpRight, Wallet } from 'lucide-react';
import { useConnection } from 'wagmi';
import { isAddressEqual, type Hash } from 'viem';
import { Button } from '../../components/Button';
import { Sheet } from '../../components/Sheet';
import { WalletChoices } from '../../components/WalletChoices';
import { formatEth } from '../../lib/format';
import { fundPlanVault, submitPlanAction, transactionError, waitForTransaction } from '../../lib/pusaka/adapter';
import { networks, transactionUrl } from '../../lib/pusaka/chains';
import { changeDemo } from '../../lib/pusaka/demo';
import { availableShares, parseFunding } from '../../lib/pusaka/math';
import type { Plan, PlanAction, VaultNetwork } from '../../lib/pusaka/types';
import { useTransaction } from '../../lib/pusaka/useTransaction';

export type Action = PlanAction | { fund: VaultNetwork; fees?: boolean };

const COPY = {
  checkIn: { title: 'Check in', description: 'Restart the waiting time. A check-in also stops an open claim.', done: 'Check-in confirmed.' },
  confirmClaim: { title: 'Confirm as a trusted contact', description: 'Two contacts must confirm to open a claim. Funds stay in the plan throughout the review period.', done: 'Contact confirmation recorded.' },
  cancelClaim: { title: 'Stop the claim', description: 'Close the current claim and start a new waiting period.', done: 'Claim stopped.' },
};

function actionKey(plan: Plan, action: Action) {
  return `pusaka-action:${plan.id.toLowerCase()}:${typeof action === 'object' ? `${action.fees ? 'fees' : 'fund'}-${action.fund}` : action}`;
}

interface Props {
  open: boolean;
  plan: Plan;
  now: number;
  action: Action;
  onClose(): void;
  onSaved(label: string, network: VaultNetwork, hash?: Hash): void;
}

export function ActionSheet({ open, plan, now, action, onClose, onSaved }: Props) {
  const { address } = useConnection();
  const network = typeof action === 'object' ? action.fund : 'base';
  const funding = typeof action === 'object';
  const fees = typeof action === 'object' && action.fees === true;
  const vault = plan.vaults.find(({ chain }) => chain === network);
  const copy = typeof action === 'object' ? {
    title: fees ? `Fund callback fees on ${networks[network].label}` : `Fund on ${networks[network].label}`,
    description: fees ? 'Deposit test ETH into the vault’s Reactive callback reserve.' : 'Send test ETH from your wallet to this plan’s vault.',
    done: fees ? 'Callback fee deposit confirmed.' : 'Vault funding confirmed.',
  } : COPY[action];
  const [value, setValue] = useState('');
  const [issue, setIssue] = useState<string | null>(null);
  const tx = useTransaction(plan.demo ? undefined : actionKey(plan, action));
  const form = useId();
  const amountField = useId();
  const owner = !!address && isAddressEqual(address, plan.owner);
  const contact = !!address && plan.witnesses.some((item) => item.confirmed !== true && isAddressEqual(address, item.address));
  const eligible = plan.demo || (action === 'confirmClaim' ? contact : owner);
  const beforeReviewEnds = plan.status === 'review' && plan.claimOpenedAt !== null && plan.claimOpenedAt + plan.reviewPeriod > now;
  const available = action === 'cancelClaim' ? beforeReviewEnds
    : action === 'checkIn' ? plan.status === 'active' || beforeReviewEnds
      : plan.status === 'active' || (fees && (plan.status === 'review' || (plan.status === 'distributed' && network === 'unichain' && vault?.paidOut === false)));

  async function submit() {
    if (!tx.hash && (!eligible || !available)) return;
    setIssue(null);
    const amount = funding && !tx.hash ? parseFunding(value) : null;
    if (funding && !tx.hash) {
      if (amount === null) { setIssue('Enter a positive ETH amount with up to 18 decimal places.'); return; }
      if (!fees && availableShares((vault?.balance ?? 0n) + amount, plan.heirs, plan.bequestShare).some((share) => share === 0n)) {
        setIssue('Increase the funding so every heir receives a share.');
        return;
      }
    }
    if (plan.demo) {
      try {
        changeDemo(plan.id, typeof action === 'object' ? { ...action, amount: amount! } : action);
        onSaved(copy.done, network);
      } catch (error) { setIssue(transactionError(error)); }
      return;
    }
    const receipt = await tx.run(
      () => typeof action === 'object' ? fundPlanVault(plan, network, amount!, address!, fees) : submitPlanAction(plan, action, address!),
      (hash, replace) => waitForTransaction(network, hash, replace),
    );
    if (receipt) onSaved(copy.done, network, receipt.transactionHash);
  }

  const button = tx.hash ? 'Check confirmation' : plan.demo ? 'Confirm in demo' : 'Continue to wallet';
  const canSubmit = !!tx.hash || (eligible && available);
  return (
    <Sheet open={open} onClose={onClose} dismissible={!tx.busy} size="sm" title={copy.title} description={copy.description}
      footer={canSubmit && <Button type="submit" form={form} size="lg" block loading={tx.busy} icon={plan.demo ? undefined : <Wallet />}>
        {tx.busy ? tx.hash ? 'Waiting for confirmation…' : 'Check your wallet…' : button}
      </Button>}>
      <form id={form} className="pn-action-body" noValidate onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        {funding && !tx.hash && (
          <label className="pn-input" htmlFor={amountField}>
            <span>Amount in ETH</span>
            <input id={amountField} value={value} onChange={(event) => setValue(event.target.value)} placeholder="0.01" inputMode="decimal" disabled={tx.busy} />
          </label>
        )}
        {tx.hash && <a className="pn-external" href={transactionUrl(network, tx.hash)} target="_blank" rel="noreferrer">View submitted transaction <ArrowUpRight size={16} /></a>}
        {!plan.demo && !tx.hash && !address && <WalletChoices />}
        {!plan.demo && !tx.hash && address && !eligible && (
          <p className="pn-note">
            {action === 'confirmClaim' ? 'Connect a trusted contact’s wallet that has yet to confirm.' : 'Connect the plan owner’s wallet for this action.'}
          </p>
        )}
        {!tx.hash && !available && <p className="pn-note">This action is unavailable in the plan’s current state.</p>}
        {funding && plan.demo && <p className="pn-note">{formatEth(plan.vaults.find(({ chain }) => chain === network)?.balance ?? 0n)} simulated vault balance</p>}
        {(issue || tx.error) && <p className="pn-error" role="alert">{issue ?? tx.error}</p>}
      </form>
    </Sheet>
  );
}
