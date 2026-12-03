import { useId, useState } from 'react';
import { ArrowUpRight, Wallet } from 'lucide-react';
import { useConnection } from 'wagmi';
import { isAddressEqual, type Address, type Hash } from 'viem';
import { Button } from '../../components/Button';
import { Sheet } from '../../components/Sheet';
import { WalletChoices } from '../../components/WalletChoices';
import { formatEth } from '../../lib/format';
import { actionAvailable, actionNetwork, actionTransactionKey } from '../../lib/pusaka/actions';
import { confirmPlanPayout, satelliteWithdrawalNonce, submitPlanAction, transactionError, waitForTransaction } from '../../lib/pusaka/adapter';
import { addressFrom, networks, transactionUrl } from '../../lib/pusaka/chains';
import { changeDemo } from '../../lib/pusaka/demo';
import { parseFunding } from '../../lib/pusaka/math';
import type { Plan, PlanAction, SatelliteWithdrawal, VaultNetwork } from '../../lib/pusaka/types';
import { useTransaction } from '../../lib/pusaka/useTransaction';
import { formatToken } from './planLabels';

export interface SavedAction {
  label: string;
  network: VaultNetwork;
  hash?: Hash;
  withdrawal?: SatelliteWithdrawal;
}

const CHECK_IN = {
  title: 'Check in',
  description: 'Start a new waiting period and clear any contact confirmations.',
  done: 'Checked in. A new waiting period has started.',
};

const STOP_CLAIM = {
  title: 'Stop this claim?',
  description: 'Confirm that you’re still here. The claim closes and a new waiting period starts.',
  done: 'Claim stopped. A new waiting period has started.',
};

function actionCopy(plan: Plan, action: PlanAction, network: VaultNetwork) {
  if (action === 'checkIn') return plan.status === 'review' ? STOP_CLAIM : CHECK_IN;
  if (action === 'confirmClaim') return {
    title: 'Confirm as a trusted contact',
    description: 'Two of the three contacts can open a claim. The owner can stop it during the review period.',
    done: 'Contact confirmation recorded.',
  };
  if (action === 'finalizePayout') return {
    title: 'Finalize payout',
    description: plan.vaults.length > 1
      ? 'Distribute the Base Sepolia vault. Reactive relays the payout to the linked Unichain vault.'
      : 'Distribute the Base Sepolia vault to the recipients in the plan.',
    done: 'Base Sepolia payout finalized.',
  };
  if (action === 'openClaim') return {
    title: 'Open the claim',
    description: 'The waiting period ended without a check-in. Reactive normally opens the claim on its own. If that is late, anyone can open it here. The review period then starts, and the owner can still stop the claim.',
    done: 'Claim opened. The review period has started.',
  };
  if (action === 'cancelPlan') return {
    title: 'Close this plan?',
    description: plan.vaults.length > 1
      ? 'Close the plan permanently. You can withdraw from Base right away. Reactive must release the linked Unichain vault before you can withdraw there.'
      : 'Close the plan permanently. You can withdraw the remaining ETH to your own wallet.',
    done: 'Plan closed.',
  };

  const name = networks[action.chain].label;
  if (action.kind === 'checkIn') return {
    title: 'Check in from Unichain',
    description: 'Record proof of life on ' + name + '. Reactive relays it to Base Sepolia, where a new waiting period starts.',
    done: 'Checked in on ' + name + '. Reactive will relay it to Base Sepolia.',
  };
  if (action.kind === 'pledge' || action.kind === 'revoke') {
    const vault = plan.vaults.find(({ chain }) => chain === action.chain);
    const symbol = vault?.tokens?.find(({ address }) => action.token && isAddressEqual(address, action.token))?.symbol ?? 'token';
    return action.kind === 'pledge' ? {
      title: 'Pledge ' + symbol + ' on ' + name,
      description: 'Your ' + symbol + ' stays in your wallet. At payout the vault collects whatever ' + symbol + ' this wallet holds then. You can revoke at any time before that.',
      done: symbol + ' pledged on ' + name + '.',
    } : {
      title: 'Revoke the ' + symbol + ' pledge',
      description: 'Set the vault’s allowance back to zero. Your ' + symbol + ' stays in your wallet and is no longer collected at payout.',
      done: symbol + ' pledge revoked on ' + name + '.',
    };
  }
  if (action.kind === 'deposit') return {
    title: 'Deposit ETH',
    description: 'Add test ETH to the estate on ' + name + '.',
    done: 'Deposit confirmed on ' + name + '.',
  };
  if (action.kind === 'fees') return {
    title: 'Fund callback fees',
    description: 'Add test ETH to the Reactive fee reserve on ' + name + '. The reserve pays for automatic callbacks.',
    done: 'Callback reserve funded on ' + name + '.',
  };
  if (action.kind === 'recover') return {
    title: 'Withdraw deferred ETH',
    description: 'Sign with the receiving wallet and choose an address that can receive ETH on ' + name + '.',
    done: 'Deferred ETH withdrawn on ' + name + '.',
  };
  if (network !== action.chain && !plan.demo) return {
    title: 'Request a Unichain withdrawal',
    description: 'Authorize the withdrawal on Base Sepolia. Reactive delivers the ETH to your owner address on Unichain Sepolia. This also restarts your waiting period.',
    done: 'Withdrawal authorized on Base. Waiting for Unichain delivery.',
  };
  return {
    title: 'Withdraw ETH',
    description: 'Return ETH from ' + name + ' to the owner wallet.' + (plan.status === 'active' ? ' This also restarts the waiting period.' : ''),
    done: 'Withdrawal confirmed on ' + name + '.',
  };
}

interface Props {
  open: boolean;
  plan: Plan;
  now: number;
  action: PlanAction;
  resumeOn?: VaultNetwork;
  payoutRecipient?: Address;
  onClose(): void;
  onSaved(result: SavedAction): void;
}

export function ActionSheet({ open, plan, now, action, resumeOn, payoutRecipient, onClose, onSaved }: Props) {
  const { address } = useConnection();
  const [network] = useState(() => resumeOn ?? actionNetwork(plan, action));
  const [copy] = useState(() => actionCopy(plan, action, network));
  const [value, setValue] = useState('');
  const [issue, setIssue] = useState<string | null>(null);
  const tx = useTransaction(plan.demo ? undefined : actionTransactionKey(plan, action, network, payoutRecipient));
  const form = useId();
  const field = useId();
  const kind = typeof action === 'object' ? action.kind : null;
  const needsInput = kind === 'deposit' || kind === 'fees' || kind === 'withdraw' || kind === 'recover';
  const vault = typeof action === 'object' ? plan.vaults.find(({ chain }) => chain === action.chain) : undefined;
  const token = typeof action === 'object' && action.token
    ? vault?.tokens?.find(({ address: item }) => isAddressEqual(item, action.token!)) : undefined;
  const isOwner = !!address && isAddressEqual(address, plan.owner);
  const contact = !!address && plan.witnesses.some((item) => item.confirmed !== true && isAddressEqual(address, item.address));
  const isRecipient = !!address && !!payoutRecipient && isAddressEqual(address, payoutRecipient);
  const eligible = plan.demo || (action === 'finalizePayout' || action === 'openClaim' ? !!address
    : action === 'confirmClaim' ? contact : kind === 'recover' ? isRecipient : isOwner);
  const available = actionNetwork(plan, action) === network && actionAvailable(plan, action, now);
  const canSubmit = !!tx.hash || (eligible && available);

  async function submit() {
    if (!canSubmit) return;
    setIssue(null);
    let amount: bigint | undefined;
    let recipient: Address | undefined;
    if (needsInput && !tx.hash) {
      if (kind === 'recover') {
        recipient = addressFrom(value) ?? undefined;
        if (!recipient) { setIssue('Enter a valid receiving address.'); return; }
      } else {
        amount = parseFunding(value) ?? undefined;
        if (!amount) { setIssue('Enter a positive ETH amount with up to 18 decimal places.'); return; }
      }
    }
    if (plan.demo) {
      if (action === 'finalizePayout') return;
      try {
        if (typeof action === 'string') changeDemo(plan.id, action);
        else if (action.kind === 'checkIn') changeDemo(plan.id, 'checkIn');
        else if (action.kind === 'deposit' || action.kind === 'fees' || action.kind === 'withdraw') {
          changeDemo(plan.id, { kind: action.kind, chain: action.chain, amount: amount! });
        } else if (action.kind !== 'recover') throw new Error('Token pledges are not simulated in the demo.');
        onSaved({ label: copy.done, network });
      } catch (error) { setIssue(transactionError(error)); }
      return;
    }
    const receipt = await tx.run(
      () => submitPlanAction(plan, action, address!, amount, recipient),
      (hash, replace) => action === 'finalizePayout' ? confirmPlanPayout(plan, hash, replace) : waitForTransaction(network, hash, replace),
    );
    if (receipt) {
      const hash = receipt.transactionHash;
      const nonce = kind === 'withdraw' && vault?.chain === 'unichain' && network === 'base'
        ? satelliteWithdrawalNonce(plan.vaults[0].address, receipt) : undefined;
      onSaved({ label: copy.done, network, hash, withdrawal: nonce === undefined ? undefined : { hash, nonce } });
    }
  }

  const button = tx.hash ? 'Check confirmation' : plan.demo ? 'Confirm in demo' : 'Continue to wallet';
  return (
    <Sheet open={open} onClose={onClose} dismissible={!tx.busy} size="sm" title={copy.title} description={copy.description}
      footer={canSubmit && <Button type="submit" form={form} size="lg" block loading={tx.busy}
        variant={action === 'cancelPlan' ? 'danger' : 'primary'} icon={plan.demo ? undefined : <Wallet />}>
        {tx.busy ? tx.hash ? 'Waiting for confirmation…' : 'Check your wallet…' : button}
      </Button>}>
      <form id={form} className="pn-action-body" noValidate onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        {needsInput && !tx.hash && (
          <label className="pn-input" htmlFor={field}>
            <span>{kind === 'recover' ? 'Receiving address' : 'Amount in ETH'}</span>
            <input id={field} value={value} onChange={(event) => setValue(event.target.value)} placeholder={kind === 'recover' ? '0x…' : '0.01'}
              inputMode={kind === 'recover' ? 'text' : 'decimal'} autoComplete="off" spellCheck={false} disabled={tx.busy}
              aria-invalid={!!issue || undefined} />
          </label>
        )}
        {kind === 'withdraw' && vault?.balance != null && !tx.hash && <p className="pn-note">{formatEth(vault.balance)} in the vault</p>}
        {token && token.pledged !== null && !tx.hash && (
          <p className="pn-note">Pledged now: {formatToken(token.pledged, token.decimals, token.symbol)}</p>
        )}
        {tx.hash && <a className="pn-external" href={transactionUrl(network, tx.hash)} target="_blank" rel="noreferrer">View submitted transaction <ArrowUpRight size={16} aria-hidden /></a>}
        {!plan.demo && !tx.hash && !address && <WalletChoices />}
        {!plan.demo && !tx.hash && address && !eligible && (
          <p className="pn-note">{action === 'confirmClaim' ? 'Connect a trusted contact who has yet to confirm.'
            : kind === 'recover' ? 'Connect the receiving wallet to withdraw.' : 'Connect the plan owner’s wallet for this action.'}</p>
        )}
        {!tx.hash && !available && <p className="pn-note">This action is unavailable in the plan’s current state.</p>}
        {(issue || tx.error) && <p className="pn-error" role="alert">{issue ?? tx.error}</p>}
      </form>
    </Sheet>
  );
}
