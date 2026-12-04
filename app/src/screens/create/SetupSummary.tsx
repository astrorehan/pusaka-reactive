import { ShieldCheck } from 'lucide-react';
import { formatEth, sharePercent } from '../../lib/format';
import { parseFunding, WAD } from '../../lib/pusaka/math';
import { bequestShare, periodSeconds, periodText, SPLIT_LABELS, type Draft, type Resolved } from './model';
import { ShareBar } from './ShareBar';

export function SetupSummary({ draft, resolved, settings }: { draft: Draft; resolved: Resolved; settings: Record<string, string> }) {
  const funding = parseFunding(draft.funding);
  const bequest = bequestShare(draft.bequest);
  const contacts = draft.witnesses.filter((_, index) => !settings[`witness.${index}`]).length;
  const wait = periodSeconds(draft.wait, draft.waitUnit) ? periodText(draft.wait, draft.waitUnit) : '—';
  const review = periodSeconds(draft.review, draft.reviewUnit) ? periodText(draft.review, draft.reviewUnit) : '—';

  return (
    <aside className="pw-card pw-setup-side" aria-labelledby="setup-summary">
      <header className="pw-card-heading">
        <h2 id="setup-summary">Plan summary</h2>
        <span className="pw-symbol pw-symbol--accent"><ShieldCheck size={18} aria-hidden /></span>
      </header>
      <dl className="pw-details">
        <div><dt>Share method</dt><dd>{SPLIT_LABELS[draft.mode]}</dd></div>
        <div><dt>Heirs</dt><dd>{resolved.heirs.length}</dd></div>
        <div><dt>Trusted contacts</dt><dd>{contacts} of 3 entered</dd></div>
        <div><dt>Waiting time</dt><dd>{wait}</dd></div>
        <div><dt>Review period</dt><dd>{review}</dd></div>
        {bequest && <div><dt>Bequest</dt><dd>{draft.bequest?.percent.trim() === '1/3' ? '⅓ of estate' : `${sharePercent(bequest, WAD)}% of estate`}</dd></div>}
        {draft.useSatellite && <div><dt>Linked vault</dt><dd>Unichain Sepolia</dd></div>}
        {funding !== null && <div><dt>Initial funding</dt><dd>{formatEth(funding)}</dd></div>}
      </dl>
      {resolved.heirs.length > 0 && <ShareBar heirs={resolved.heirs} total={resolved.total} assigned={resolved.customSum} />}
    </aside>
  );
}
