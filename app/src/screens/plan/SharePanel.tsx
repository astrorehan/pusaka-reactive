import { useId, useState } from 'react';
import { CalendarPlus, Share2 } from 'lucide-react';
import type { Address } from 'viem';
import { Button } from '../../components/Button';
import { CopyButton } from '../../components/CopyButton';
import { QrCode } from '../../components/QrCode';
import { Sheet } from '../../components/Sheet';
import { downloadFile } from '../../lib/download';
import { shortAddress } from '../../lib/format';
import { inactivityDeadline, reviewDeadline } from '../../lib/pusaka/math';
import { absolutePlanLink, heirPath, planPath } from '../../lib/pusaka/paths';
import type { Plan } from '../../lib/pusaka/types';
import { buildIcs } from './ics';
import { knownHeirName } from './planLabels';

interface Props {
  open: boolean;
  onClose(): void;
  plan: Plan;
  now: number;
  owner?: boolean;
  selectedRecipient?: Address;
  onShare?(): void;
}

export function SharePanel({ open, onClose, plan, now, owner, selectedRecipient, onShare }: Props) {
  const id = useId();
  const [selected, setSelected] = useState<string>(selectedRecipient ?? '');
  const [notice, setNotice] = useState('');
  const recipient = plan.heirs.find(({ address }) => address === selected)?.address
    ?? (plan.bequest?.recipient === selected ? plan.bequest?.recipient : undefined);
  const url = absolutePlanLink(recipient ? heirPath(plan.id, recipient) : planPath(plan.id));
  const deadline = plan.status === 'active' ? inactivityDeadline(plan) : plan.status === 'review' ? reviewDeadline(plan) : null;

  function reminder() {
    if (deadline === null || deadline <= now) return;
    const title = owner && !recipient ? 'Check in on your Pusaka plan' : 'Check the Pusaka plan status';
    const description = owner && !recipient
      ? 'Open the plan and check in before the deadline to start a new waiting period.'
      : 'Open the plan to see the latest status and estimated payout.';
    const lead = owner && !recipient ? Math.min(86_400, Math.floor((deadline - now) / 5)) : 0;
    downloadFile('pusaka-reminder.ics', buildIcs({ title, description, url, at: (deadline - lead) * 1000 }), 'text/calendar;charset=utf-8');
    setNotice('Calendar reminder downloaded.');
  }

  async function share() {
    try {
      await navigator.share({ title: recipient ? 'Your Pusaka payout' : 'Pusaka inheritance plan', url });
      onShare?.();
      setNotice('Link shared.');
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setNotice('Sharing is unavailable. Copy the link to share it.');
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Share plan" size="sm" description={plan.demo && plan.id !== 'demo'
      ? 'This custom demo plan is saved in this browser.'
      : 'Share the full plan, or send each recipient a link to their address and payout status.'}>
      <div className="pn-share">
        <label className="pn-input" htmlFor={id}>
          <span>Link to share</span>
          <select id={id} value={selected} onChange={(event) => { setSelected(event.target.value); setNotice(''); }}>
            <option value="">Full plan</option>
            {plan.heirs.map((item, index) => <option key={item.address} value={item.address}>{knownHeirName(plan, item) ?? 'Heir ' + (index + 1) + ' · ' + shortAddress(item.address)}</option>)}
            {plan.bequest && <option value={plan.bequest.recipient}>Bequest recipient</option>}
          </select>
        </label>
        <QrCode key={url} value={url} size={156} label="Plan link QR code" />
        <div className="pn-share__link"><span className="mono" title={url}>{url}</span><CopyButton value={url} label="Copy selected link" onCopied={onShare} /></div>
        <div className="pn-actions pn-share__actions">
          {typeof navigator.share === 'function' && <Button type="button" variant="secondary" icon={<Share2 />} onClick={() => void share()}>Share link</Button>}
          {deadline !== null && deadline > now && <Button type="button" variant="secondary" icon={<CalendarPlus />} onClick={reminder}>Calendar reminder</Button>}
        </div>
        {notice && <p className="pn-note" role="status">{notice}</p>}
      </div>
    </Sheet>
  );
}
