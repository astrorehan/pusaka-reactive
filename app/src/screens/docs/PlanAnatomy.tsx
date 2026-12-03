// The anatomy of a plan page: a still copy of the plan card with seven numbered pins. Pointing at a pin lights its
// row in the key and the other way round; both lead to the part of the reader that explains it. The card is a
// picture, not the live page: fixed numbers, the recorded family's split, nothing to press inside it.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Activity, ArrowRight, ArrowUpRight, Check, UsersRound } from 'lucide-react';
import { ChainBadge, ChainGlyph } from '../../components/ChainMark';
import { heirColor } from '../../lib/format';
import { ShareFlower } from '../home/ShareFlower';
import { CountdownRing } from '../plan/CountdownRing';
import { RECORDED_BEQUEST, percent, recordedSplit } from './evidence';

const PARTS = [
  { title: 'Status and countdown', desc: 'How long the waiting time has left, or the review period once a claim is open.', section: 'claims-and-review' },
  { title: 'Heirs and shares', desc: 'Every heir’s exact share, from faraid or your own numbers, with a bequest paid first.', section: 'create-a-plan' },
  { title: 'Vaults on two chains', desc: 'One vault on Base and one on Unichain. Both pay the same split.', section: 'one-split-two-chains' },
  { title: 'Fee reserve', desc: 'What each vault keeps aside to pay for Reactive’s callbacks. Top it up with Fund fees.', section: 'callback-fees' },
  { title: 'Check in or stop a claim', desc: 'One button restarts the waiting time, or stops a claim during the review.', section: 'proof-of-life' },
  { title: 'Trusted contacts', desc: 'Three addresses. Two of them together can open a claim early, but never move funds.', section: 'claims-and-review' },
  { title: 'Activity and evidence', desc: 'Each loop with its transactions on Base, Lasna and Unichain, a click from the explorer.', section: 'recorded-run' },
];

function Card() {
  const split = recordedSplit();
  return (
    <div className="pa-card" aria-hidden>
      <div className="pa-card__top">
        <span className="pa-card__title">Inheritance plan</span>
        <span className="pa-card__chains">
          <ChainBadge chain="base" size="sm" /><ChainBadge chain="unichain" size="sm" /><ChainBadge chain="lasna" size="sm" />
        </span>
      </div>

      <div className="pa-card__status">
        <CountdownRing status="active" secondsLeft={18 * 86400 + 6 * 3600} periodSeconds={30 * 86400} />
        <div className="pa-card__state">
          <span className="pa-tag">Waiting period</span>
          <strong>A claim can open in 18 days</strong>
          <span className="pa-card__button"><Check /> Check in</span>
        </div>
      </div>

      <div className="pa-card__heirs">
        <ShareFlower heirs={split.map((part) => ({ name: part.label, share: part.share }))} size={64} />
        <ul>
          {split.map((part, index) => (
            <li key={part.label}>
              <span className="pa-dot" style={{ background: heirColor(index) }} />
              <span>{part.label}</span>
              <span className="pa-num">{percent(part.share)}</span>
            </li>
          ))}
          <li className="pa-card__bequest"><span className="pa-dot" /><span>Bequest</span><span className="pa-num">{percent(RECORDED_BEQUEST)}</span></li>
        </ul>
      </div>

      <div className="pa-card__vaults">
        {([['base', 'Base Sepolia', '0.42 ETH', 72], ['unichain', 'Unichain Sepolia', '0.18 ETH', 48]] as const).map(([chain, label, amount, fee]) => (
          <div key={chain} className="pa-vault">
            <ChainGlyph chain={chain} size={16} />
            <span className="pa-vault__name">{label}</span>
            <span className="pa-num">{amount}</span>
            <span className="pa-meter"><span style={{ width: `${fee}%` }} /></span>
          </div>
        ))}
      </div>

      <div className="pa-card__foot">
        <span><UsersRound /> 2 of 3 contacts can open a claim</span>
        <span><Activity /> Proof of life from Unichain <ArrowUpRight /></span>
      </div>
    </div>
  );
}

export function PlanAnatomy() {
  const [lit, setLit] = useState<number | null>(null);
  const navigate = useNavigate();
  const point = (n: number) => ({
    onMouseEnter: () => setLit(n), onMouseLeave: () => setLit(null),
    onFocus: () => setLit(n), onBlur: () => setLit(null),
  });

  return (
    <section className="docs-anatomy" aria-labelledby="anatomy-title">
      <div className="docs-anatomy__head">
        <p className="docs-kicker">/ One plan page</p>
        <h2 className="docs-heading" id="anatomy-title">Everything about a plan is on one page. Every part has a guide.</h2>
      </div>
      <div className="pa-grid">
        <figure className="pa-figure">
          <div className="pa-stage">
            <Card />
            {PARTS.map((part, index) => (
              <button key={part.title} type="button" className={`pa-pin pa-pin--${index + 1}`} data-lit={lit === index + 1 || undefined}
                aria-label={`${index + 1}: ${part.title}`} onClick={() => navigate({ hash: `#${part.section}` })} {...point(index + 1)}>
                {index + 1}
              </button>
            ))}
          </div>
          <figcaption className="pa-caption">The recorded plan: faraid shares after a 10% bequest, with vaults on Base and Unichain.</figcaption>
        </figure>

        <ol className="pa-key">
          {PARTS.map((part, index) => (
            <li key={part.title}>
              <Link className="pa-row" to={{ hash: `#${part.section}` }} data-lit={lit === index + 1 || undefined} {...point(index + 1)}>
                <span className="pa-row__num">{String(index + 1).padStart(2, '0')}</span>
                <span>
                  <span className="pa-row__title">{part.title}</span>
                  <span className="pa-row__desc">{part.desc}</span>
                </span>
                <ArrowRight aria-hidden />
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
