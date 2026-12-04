import { useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, Check, Clock3, ShieldCheck, Users } from 'lucide-react';
import { formatEther } from 'viem';
import { ChainBadge, ChainPill, EthMark, EthPill } from '../../components/ChainMark';
import { formatEth, heirColor, sharePercent, shortAddress } from '../../lib/format';
import { addressUrl, networks, transactionUrl } from '../../lib/pusaka/chains';
import { proofOfLifeNote } from '../../lib/pusaka/loops';
import { MAX_BEQUEST_SHARE, reviewDeadline, WAD } from '../../lib/pusaka/math';
import { heirPath } from '../../lib/pusaka/paths';
import type { LoopTrace, Plan, Vault } from '../../lib/pusaka/types';
import { Disclosure } from './bits';
import { heirLabel, statusLabel } from './planLabels';
import { heirChainPayments, sumKnownAmounts, totalAllocatedEth, vaultBequestPayment } from './payoutMath';
import { countdown, formatClock, formatDateTime, formatShortDateTime } from './time';
import { useTimeline } from './usePlan';
import './settlement.css';

/** A paid vault's amount; a vault that held nothing says so instead of a bare "0 ETH". */
function paidAmount(value: bigint | null) {
  if (value === null) return 'Allocated';
  return value === 0n ? '0 ETH · was empty' : formatEth(value);
}

interface MapRecipient {
  key: string;
  label: string;
  shareText: string;
  color: string;
  address?: string;
  totalAmount: bigint | null;
  deferred: boolean;
  path?: string;
  summaryOnly?: boolean;
}

function buildRecipients(plan: Plan): MapRecipient[] {
  const totalShare = plan.heirs.reduce((sum, heir) => sum + heir.share, 0n);
  const items: MapRecipient[] = [];

  if (plan.bequest) {
    const bequestEntries = plan.vaults.filter((v) => v.state === 'paid').map((v) => vaultBequestPayment(plan, v));
    items.push({
      key: 'bequest',
      label: 'Bequest',
      shareText: plan.bequest.share === MAX_BEQUEST_SHARE ? '⅓' : `${sharePercent(plan.bequest.share, WAD)}%`,
      color: 'var(--pw-ledger-gold)',
      address: plan.bequest.recipient,
      totalAmount: sumKnownAmounts(bequestEntries.map((entry) => entry.amount)),
      deferred: bequestEntries.some((entry) => entry.deferred),
      path: heirPath(plan.id, plan.bequest.recipient),
    });
  }

  plan.heirs.forEach((heir, index) => {
    const paidShares = heirChainPayments(plan, heir, index).filter((s) => s.settled);
    items.push({
      key: `heir-${index}`,
      label: heirLabel(plan, heir),
      shareText: `${sharePercent(heir.share, totalShare)}%`,
      color: heirColor(index),
      address: heir.address,
      totalAmount: sumKnownAmounts(paidShares.map((s) => s.amount)),
      deferred: paidShares.some((s) => s.deferred),
      path: heirPath(plan.id, heir.address),
    });
  });

  if (items.length <= 4) return items;
  const visible = items.slice(0, 3);
  const overflowCount = items.length - 3;
  return [
    ...visible,
    {
      key: 'overflow',
      // Short enough for the recipient card, which trims labels past 15 characters.
      label: `+${overflowCount} more`,
      shareText: 'See list',
      color: 'var(--pw-ledger-tint)',
      totalAmount: null,
      deferred: false,
      summaryOnly: true,
    },
  ];
}

function vaultHref(plan: Plan, vault: Vault) {
  if (plan.demo) return null;
  return vault.payoutHash ? transactionUrl(vault.chain, vault.payoutHash) : addressUrl(vault.chain, vault.address);
}

export function SettlementOverview({ plan, simulatedTraces }: { plan: Plan; simulatedTraces?: LoopTrace[] }) {
  const uid = useId();
  const navigate = useNavigate();
  const [focus, setFocus] = useState<string | null>(null);
  const timeline = useTimeline(plan);
  const traces = simulatedTraces ?? timeline.data?.traces ?? [];

  const homeVault = plan.vaults[0];
  const satelliteVault = plan.vaults.find((vault) => vault.chain === 'unichain');
  const hasSatellite = Boolean(satelliteVault);
  const allSettled = plan.vaults.every((vault) => vault.state === 'paid');
  const satelliteSettled = satelliteVault?.state === 'paid';
  const totalPaid = totalAllocatedEth(plan);
  const recipients = buildRecipients(plan);
  const byContacts = plan.claimReason === 'contacts';
  const heirCountLabel = `${plan.heirs.length} ${plan.heirs.length === 1 ? 'heir' : 'heirs'}`;
  const recipientCount = plan.heirs.length + (plan.bequest ? 1 : 0);
  const deferredCount = recipients.filter((r) => r.deferred).length;

  // Real timestamps from this plan & its recorded settlement transactions
  const payoutTrace = traces.find((t) => t.kind === 'payout');
  const satelliteTrace = traces.find((t) => t.kind === 'satellite');
  const basePaidAt = payoutTrace?.callback?.timestamp ?? null;
  const uniPaidAt = satelliteTrace?.callback?.timestamp ?? null;
  const reviewClosedAt = reviewDeadline(plan);
  const finalSettledAt = allSettled
    ? (uniPaidAt ?? basePaidAt ?? reviewClosedAt)
    : (basePaidAt ?? reviewClosedAt);
  const crossChainDelta = basePaidAt != null && uniPaidAt != null ? uniPaidAt - basePaidAt : null;

  const waitPhrase = countdown(plan.waitingPeriod).phrase;
  const reviewPhrase = countdown(plan.reviewPeriod).phrase;

  // SVG coordinates (viewBox="0 0 1000 356")
  const midY = 191;
  const baseY = hasSatellite ? 124 : midY;
  const uniY = 258;
  const recHeight = 62;
  const recGap = 12;
  const recStackHeight = recipients.length * recHeight + Math.max(0, recipients.length - 1) * recGap;
  const recStartY = Math.round(midY - recStackHeight / 2);

  const isHighlighted = (targets: string[]) => focus === null || targets.includes(focus);

  const dotPatternId = `${uid}-dots`;
  const arrowMintId = `${uid}-arrow-mint`;
  const arrowWarnId = `${uid}-arrow-warn`;
  const reactiveGradId = `${uid}-reactive-grad`;

  const moments = [
    {
      title: 'Last activity',
      sub: `Owner ${shortAddress(plan.owner, 6, 4)}`,
      time: plan.lastAlive ? formatShortDateTime(plan.lastAlive * 1000) : 'Recorded',
      tone: 'gold' as const,
      y: 66,
    },
    {
      title: 'Claim opened',
      sub: byContacts ? `${plan.witnessCount} of 3 contacts` : `Inactive > ${waitPhrase}`,
      time: plan.claimOpenedAt ? formatShortDateTime(plan.claimOpenedAt * 1000) : 'Recorded',
      tone: 'warn' as const,
      y: 148,
    },
    {
      title: 'Review ended',
      sub: `No check-in · ${reviewPhrase}`,
      time: reviewClosedAt ? formatShortDateTime(reviewClosedAt * 1000) : 'Closed',
      tone: 'mint' as const,
      y: 230,
    },
  ];

  return (
    <section className="pn-card pn-settled" aria-labelledby="settled-heading">
      <div className="pn-settled__top">
        <div className="pn-settled__badges">
          <span className="pn-status" data-status={plan.status}>{statusLabel(plan)}</span>
          {finalSettledAt !== null && (
            <span className="pn-settled__meta">
              <Clock3 size={13} aria-hidden />
              {`${allSettled ? 'Settled' : 'Base paid'} ${formatDateTime(finalSettledAt * 1000)}`}
            </span>
          )}
          {plan.demo && <span className="pn-settled__meta">Simulated run</span>}
        </div>
        <span className={`pn-settled__proof${deferredCount > 0 || !allSettled ? ' pn-settled__proof--warn' : ''}`}>
          {byContacts ? <Users size={14} aria-hidden /> : <ShieldCheck size={14} aria-hidden />}
          {deferredCount > 0
            ? `${deferredCount} deferred transfer pending`
            : allSettled
              ? `${recipientCount} of ${recipientCount} recipients paid`
              : 'Waiting on Unichain payout'}
        </span>
      </div>

      <h2 id="settled-heading" className="pn-settled__story">
        {allSettled ? (
          <>
            {'This plan paid out '}
            {totalPaid !== null ? (
              <>
                <EthPill amount={formatEth(totalPaid)} dark />
                {' from '}
              </>
            ) : 'the estate from '}
            <ChainPill chain="base" dark />
            {hasSatellite && (
              <>
                {' and '}
                <ChainPill chain="unichain" dark />
              </>
            )}
            <span className="pn-settled__story-muted">
              {byContacts
                ? ` — after ${plan.witnessCount} trusted contacts opened the claim and ${reviewPhrase} of review closed with no check-in, ${heirCountLabel} received their shares.`
                : ` — after ${waitPhrase} of inactivity and ${reviewPhrase} of review with no check-in, ${heirCountLabel} received their shares.`}
            </span>
          </>
        ) : (
          <>
            <ChainPill chain="base" dark />
            {' paid out '}
            {homeVault.paid !== null ? <EthPill amount={formatEth(homeVault.paid)} dark /> : 'the home vault'}
            {` to ${heirCountLabel}`}
            <span className="pn-settled__story-muted">
              {' — '}
            </span>
            <ChainPill chain="unichain" dark />
            <span className="pn-settled__story-muted">
              {' has not settled its payout yet.'}
            </span>
          </>
        )}
      </h2>

      {/* Desktop / Tablet Visual Estate Payout Map */}
      <figure className="pn-bp" aria-label="Visual summary of what happened to this plan">
        <div className="pn-bp__canvas">
          <svg
            className="pn-bp__svg"
            viewBox="0 0 1000 356"
            role="img"
            aria-label={`Estate payout summary: last owner activity led to claim opening and review closing, then ${hasSatellite ? 'Base Sepolia and Unichain Sepolia vaults' : 'the Base Sepolia vault'} paid out to ${heirCountLabel}.`}
          >
            <defs>
              <pattern id={dotPatternId} width="20" height="20" patternUnits="userSpaceOnUse">
                <circle cx="1.5" cy="1.5" r="1.1" fill="rgb(255 248 236 / 0.09)" />
              </pattern>
              <marker id={arrowMintId} viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
                <path d="M1.5 1.5L8.5 5L1.5 8.5" fill="none" stroke="#91e6d7" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </marker>
              <marker id={arrowWarnId} viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
                <path d="M1.5 1.5L8.5 5L1.5 8.5" fill="none" stroke="#f0c98e" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </marker>
              <linearGradient id={reactiveGradId} x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
                <stop stopColor="#62D0FF" />
                <stop offset="0.5" stopColor="#3C2EFF" />
                <stop offset="1" stopColor="#CBB5FF" />
              </linearGradient>
            </defs>

            <rect width="1000" height="356" fill={`url(#${dotPatternId})`} />

            {/* Column 1 frame: What happened */}
            <rect x="20" y="22" width="286" height="312" rx="18" fill="rgb(255 248 236 / 0.02)" stroke="rgb(255 248 236 / 0.13)" strokeWidth="1.2" />
            <text x="38" y="48" fontSize="11.5" className="mono" fill="#a7b7ce">What happened</text>

            {/* Vertical chronological spine */}
            <path d="M46 98 V262" stroke="rgb(255 248 236 / 0.2)" strokeWidth="1.5" strokeDasharray="3 4" />

            {moments.map((moment) => {
              const dotColor = moment.tone === 'gold' ? '#f0c98e' : moment.tone === 'warn' ? '#fb923c' : '#91e6d7';
              const strokeColor = moment.tone === 'mint' ? 'rgb(145 230 215 / 0.45)' : 'rgb(255 248 236 / 0.12)';
              return (
                <g key={moment.title}>
                  <circle cx="46" cy={moment.y + 32} r="5.5" fill="#0d1626" stroke={dotColor} strokeWidth="2.2" />
                  <rect x="62" y={moment.y} width="228" height="64" rx="12" fill="#162338" stroke={strokeColor} strokeWidth="1.2" />
                  <text x="76" y={moment.y + 25} fontSize="12.5" fontWeight="620" fill="#fff8ec">{moment.title}</text>
                  <text x="278" y={moment.y + 25} textAnchor="end" fontSize="10.5" className="mono" fill={moment.tone === 'mint' ? '#91e6d7' : '#a7b7ce'}>
                    {moment.time}
                  </text>
                  <text x="76" y={moment.y + 47} fontSize="11" className="mono" fill="#c6d2e4">{moment.sub}</text>
                </g>
              );
            })}

            {/* Column 2 frame: Vaults paid */}
            <rect x="392" y="22" width="260" height="312" rx="18" fill="rgb(145 230 215 / 0.025)" stroke="rgb(145 230 215 / 0.2)" strokeWidth="1.2" />
            <text x="410" y="48" fontSize="11.5" className="mono" fill="#91e6d7">
              {allSettled ? 'Vaults paid' : 'Vault status'}
            </text>

            {/* Column 3 frame: Received by */}
            <rect x="712" y="22" width="268" height="312" rx="18" fill="rgb(255 248 236 / 0.02)" stroke="rgb(255 248 236 / 0.13)" strokeWidth="1.2" />
            <text x="730" y="48" fontSize="11.5" className="mono" fill="#f0c98e">
              {`Received by · ${heirCountLabel}`}
            </text>

            {/* Connectors: Review closed -> Reactive hub -> Vaults */}
            <path
              d="M290 262 C318 262 318 191 329 191"
              fill="none"
              stroke="#91e6d7"
              strokeWidth="2.1"
              strokeLinecap="round"
              opacity={isHighlighted(['base', 'unichain']) ? 0.9 : 0.3}
            />
            <path
              d={hasSatellite ? `M367 184 C380 184 378 ${baseY} 398 ${baseY}` : `M367 191 H398`}
              fill="none"
              stroke="#91e6d7"
              strokeWidth="2.2"
              strokeLinecap="round"
              markerEnd={`url(#${arrowMintId})`}
              opacity={isHighlighted(['base']) ? 0.95 : 0.25}
            />
            {hasSatellite && (
              <path
                d={`M367 198 C380 198 378 ${uniY} 398 ${uniY}`}
                fill="none"
                stroke={satelliteSettled ? '#f472c4' : '#f0c98e'}
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeDasharray={satelliteSettled ? undefined : '5 5'}
                markerEnd={`url(#${satelliteSettled ? arrowMintId : arrowWarnId})`}
                opacity={isHighlighted(['unichain']) ? 0.92 : 0.25}
              />
            )}

            {/* Fan-out payout wires: Vaults -> Recipients */}
            {recipients.map((recipient, idx) => {
              const targetY = recStartY + idx * (recHeight + recGap) + recHeight / 2;
              const baseLit = isHighlighted(['base', recipient.key]);
              const uniLit = isHighlighted(['unichain', recipient.key]);
              return (
                <g key={`wires-${recipient.key}`}>
                  <path
                    d={`M640 ${baseY} C676 ${baseY} 680 ${targetY} 722 ${targetY}`}
                    fill="none"
                    stroke={baseLit ? '#91e6d7' : '#4a607a'}
                    strokeWidth={baseLit ? 2 : 1.3}
                    strokeOpacity={baseLit ? 0.85 : 0.22}
                    strokeLinecap="round"
                  />
                  {hasSatellite && (
                    <path
                      d={`M640 ${uniY} C676 ${uniY} 680 ${targetY} 722 ${targetY}`}
                      fill="none"
                      stroke={satelliteSettled ? (uniLit ? '#f472c4' : '#4a607a') : '#f0c98e'}
                      strokeWidth={uniLit ? 2 : 1.3}
                      strokeOpacity={uniLit ? (satelliteSettled ? 0.8 : 0.7) : 0.2}
                      strokeDasharray={satelliteSettled ? undefined : '5 5'}
                      strokeLinecap="round"
                    />
                  )}
                </g>
              );
            })}

            {/* Subtle flow beads on exposed wires */}
            <circle className="pn-bp__bead" r="3.4" fill="#91e6d7">
              <animateMotion dur="2.8s" repeatCount="indefinite" path="M290 262 C318 262 318 191 329 191" />
            </circle>
            <circle className="pn-bp__bead" r="3.4" fill="#91e6d7">
              <animateMotion dur="2.4s" begin="0.7s" repeatCount="indefinite" path={hasSatellite ? `M367 184 C380 184 378 ${baseY} 398 ${baseY}` : 'M367 191 H398'} />
            </circle>
            {hasSatellite && (
              <circle className="pn-bp__bead" r="3.4" fill={satelliteSettled ? '#f472c4' : '#f0c98e'}>
                <animateMotion dur="2.6s" begin="1.2s" repeatCount="indefinite" path={`M367 198 C380 198 378 ${uniY} 398 ${uniY}`} />
              </circle>
            )}

            {/* Compact Reactive bridge medallion */}
            <g>
              <title>
                {hasSatellite && crossChainDelta !== null && crossChainDelta >= 0
                  ? `Reactive Network carried the payout from Base to Unichain in ${crossChainDelta} s (a cross-chain callback).`
                  : 'Reactive Network runs the plan’s automatic steps (callbacks).'}
              </title>
              <circle cx="348" cy="191" r="19" fill="#121e33" stroke="rgb(98 208 255 / 0.55)" strokeWidth="1.5" />
              <g transform="translate(337, 180) scale(0.69)">
                <path
                  fillRule="evenodd"
                  clipRule="evenodd"
                  d="M16 32C24.8366 32 32 24.8366 32 16C32 7.16344 24.8366 0 16 0C7.16344 0 0 7.16344 0 16C0 24.8366 7.16344 32 16 32ZM16 28C22.6274 28 28 22.6274 28 16C28 9.37258 22.6274 4 16 4C9.37258 4 4 9.37258 4 16C4 22.6274 9.37258 28 16 28Z"
                  fill={`url(#${reactiveGradId})`}
                />
                <path d="M7 17L17 7V15H25L15 25V17H7Z" fill="#fff8ec" />
              </g>
              <text x="348" y="226" textAnchor="middle" fontSize="10" className="mono" fill="#a8d8ff">Reactive</text>
              {hasSatellite && crossChainDelta !== null && crossChainDelta >= 0 && (
                <text x="348" y="241" textAnchor="middle" fontSize="10" className="mono" fill="#91e6d7">{`+${crossChainDelta}s`}</text>
              )}
            </g>

            {/* Base Sepolia Vault Card */}
            <g
              className="pn-bp__node"
              tabIndex={vaultHref(plan, homeVault) ? 0 : undefined}
              role={vaultHref(plan, homeVault) ? 'link' : undefined}
              aria-label={`Base Sepolia vault: ${homeVault.paid !== null ? paidAmount(homeVault.paid) : 'Paid'}`}
              onMouseEnter={() => setFocus('base')}
              onMouseLeave={() => setFocus(null)}
              onFocus={() => setFocus('base')}
              onBlur={() => setFocus(null)}
              onClick={() => {
                const href = vaultHref(plan, homeVault);
                if (href) window.open(href, '_blank', 'noopener,noreferrer');
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  const href = vaultHref(plan, homeVault);
                  if (href) { event.preventDefault(); window.open(href, '_blank', 'noopener,noreferrer'); }
                }
              }}
            >
              <rect
                x="404"
                y={baseY - 48}
                width="236"
                height="96"
                rx="14"
                fill="#162338"
                stroke={focus === 'base' ? '#60a5fa' : 'rgb(96 165 250 / 0.45)'}
                strokeWidth={focus === 'base' ? 2 : 1.4}
              />
              <circle cx="429" cy={baseY - 19} r="13" fill="#0d1626" />
              <g transform={`translate(419, ${baseY - 29}) scale(0.18)`}>
                <path
                  d="M54.921 110.034C85.359 110.034 110.034 85.402 110.034 55.017C110.034 24.6319 85.359 0 54.921 0C26.0432 0 2.35281 22.1714 0 50.3923H72.8467V59.6416H0C2.35281 87.8625 26.0432 110.034 54.921 110.034Z"
                  fill="#0052FF"
                />
              </g>
              <text x="449" y={baseY - 15} fontSize="13.5" fontWeight="650" fill="#fff8ec">Base Sepolia</text>
              <rect x="586" y={baseY - 30} width="42" height="20" rx="10" fill="rgb(24 60 59 / 0.9)" />
              <text x="607" y={baseY - 16} textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#91e6d7">Paid</text>
              <text x="418" y={baseY + 13} fontSize="14.5" className="mono" fontWeight="620" fill="#91e6d7">
                {paidAmount(homeVault.paid)}
              </text>
              <text x="418" y={baseY + 34} fontSize="10.5" className="mono" fill="#a7b7ce">
                {shortAddress(homeVault.address, 6, 4)}
              </text>
              <text x="628" y={baseY + 34} textAnchor="end" fontSize="10.5" className="mono" fill="#c6d2e4">
                {basePaidAt !== null ? formatClock(basePaidAt * 1000) : 'Settled'}
              </text>
            </g>

            {/* Unichain Sepolia Vault Card */}
            {satelliteVault && (
              <g
                className="pn-bp__node"
                tabIndex={vaultHref(plan, satelliteVault) ? 0 : undefined}
                role={vaultHref(plan, satelliteVault) ? 'link' : undefined}
                aria-label={`Unichain Sepolia vault: ${satelliteVault.paid !== null ? paidAmount(satelliteVault.paid) : satelliteSettled ? 'Paid' : 'Waiting'}`}
                onMouseEnter={() => setFocus('unichain')}
                onMouseLeave={() => setFocus(null)}
                onFocus={() => setFocus('unichain')}
                onBlur={() => setFocus(null)}
                onClick={() => {
                  const href = vaultHref(plan, satelliteVault);
                  if (href) window.open(href, '_blank', 'noopener,noreferrer');
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    const href = vaultHref(plan, satelliteVault);
                    if (href) { event.preventDefault(); window.open(href, '_blank', 'noopener,noreferrer'); }
                  }
                }}
              >
                <rect
                  x="404"
                  y={uniY - 48}
                  width="236"
                  height="96"
                  rx="14"
                  fill="#162338"
                  stroke={focus === 'unichain' ? '#f50db4' : satelliteSettled ? 'rgb(245 13 180 / 0.45)' : 'rgb(240 201 142 / 0.55)'}
                  strokeWidth={focus === 'unichain' ? 2 : 1.4}
                />
                <circle cx="429" cy={uniY - 19} r="13" fill="#0d1626" />
                <g transform={`translate(419.5, ${uniY - 28.5}) scale(0.078)`}>
                  <path
                    d="M244 119.679C177.872 119.679 124.321 66.0743 124.321 0H119.679V119.679H0V124.321C66.1283 124.321 119.679 177.926 119.679 244H124.321V124.321H244V119.679Z"
                    fill="#F50DB4"
                  />
                </g>
                <text x="449" y={uniY - 15} fontSize="13" fontWeight="650" fill="#fff8ec">Unichain Sepolia</text>
                <rect
                  x={satelliteSettled ? 586 : 572}
                  y={uniY - 30}
                  width={satelliteSettled ? 42 : 56}
                  height="20"
                  rx="10"
                  fill={satelliteSettled ? 'rgb(24 60 59 / 0.9)' : 'rgb(59 45 33 / 0.9)'}
                />
                <text
                  x={satelliteSettled ? 607 : 600}
                  y={uniY - 16}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="600"
                  fill={satelliteSettled ? '#91e6d7' : '#ffe0ad'}
                >
                  {satelliteSettled ? 'Paid' : 'Waiting'}
                </text>
                <text x="418" y={uniY + 13} fontSize="14.5" className="mono" fontWeight="620" fill={satelliteSettled ? '#91e6d7' : '#ffe0ad'}>
                  {satelliteSettled
                    ? paidAmount(satelliteVault.paid)
                    : (satelliteVault.balance !== null ? formatEth(satelliteVault.balance) : 'Pending')}
                </text>
                <text x="418" y={uniY + 34} fontSize="10.5" className="mono" fill="#a7b7ce">
                  {shortAddress(satelliteVault.address, 6, 4)}
                </text>
                <text x="628" y={uniY + 34} textAnchor="end" fontSize="10.5" className="mono" fill="#c6d2e4">
                  {satelliteSettled ? (uniPaidAt !== null ? formatClock(uniPaidAt * 1000) : 'Settled') : 'In flight'}
                </text>
              </g>
            )}

            {/* Recipient Cards */}
            {recipients.map((recipient, idx) => {
              const topY = recStartY + idx * (recHeight + recGap);
              const active = focus === recipient.key;
              return (
                <g
                  key={recipient.key}
                  className={recipient.path ? 'pn-bp__node' : undefined}
                  tabIndex={recipient.path ? 0 : undefined}
                  role={recipient.path ? 'link' : undefined}
                  aria-label={recipient.path ? `Open receipt for ${recipient.label}` : undefined}
                  onMouseEnter={() => setFocus(recipient.key)}
                  onMouseLeave={() => setFocus(null)}
                  onFocus={() => setFocus(recipient.key)}
                  onBlur={() => setFocus(null)}
                  onClick={() => { if (recipient.path) void navigate(recipient.path); }}
                  onKeyDown={(event) => {
                    if (recipient.path && (event.key === 'Enter' || event.key === ' ')) {
                      event.preventDefault();
                      void navigate(recipient.path);
                    }
                  }}
                >
                  <rect
                    x="726"
                    y={topY}
                    width="240"
                    height={recHeight}
                    rx="13"
                    fill="#162338"
                    stroke={active ? '#91e6d7' : recipient.deferred ? 'rgb(240 201 142 / 0.45)' : 'rgb(255 248 236 / 0.14)'}
                    strokeWidth={active ? 1.8 : 1.2}
                  />
                  <circle cx="744" cy={topY + 23} r="4.5" fill={recipient.color} />
                  <text x="756" y={topY + 27} fontSize="13.5" fontWeight="620" fill="#fff8ec">
                    {recipient.label.length > 15 ? `${recipient.label.slice(0, 14)}…` : recipient.label}
                  </text>
                  <text x="954" y={topY + 27} textAnchor="end" fontSize="13" className="mono" fontWeight="650" fill="#f0c98e">
                    {recipient.shareText}
                  </text>
                  <text x="740" y={topY + 48} fontSize="10.5" className="mono" fill="#a7b7ce">
                    {recipient.address ? shortAddress(recipient.address, 6, 4) : 'Open list below'}
                  </text>
                  <text
                    x="954"
                    y={topY + 48}
                    textAnchor="end"
                    fontSize="11"
                    className="mono"
                    fontWeight="600"
                    fill={recipient.deferred ? '#ffe0ad' : '#91e6d7'}
                  >
                    {recipient.summaryOnly
                      ? ''
                      : recipient.deferred
                        ? 'Deferred'
                        : recipient.totalAmount !== null
                          ? formatEth(recipient.totalAmount)
                          : 'Paid'}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Mobile Compact Situation Flow (< 680px) */}
        <div className="pn-bp-mobile" aria-label="What happened to this plan">
          {moments.map((moment, idx) => (
            <div key={moment.title} className="pn-bp-mobile__step">
              <span className="pn-bp__step-dot">{idx + 1}</span>
              <div className="pn-bp-mobile__card">
                <div className="pn-bp-mobile__row">
                  <strong>{moment.title}</strong>
                  <span className="mono">{moment.time}</span>
                </div>
                <span>{moment.sub}</span>
              </div>
            </div>
          ))}
          <div className="pn-bp-mobile__step">
            <span className="pn-bp__step-dot"><Check size={12} aria-hidden /></span>
            <div className="pn-bp-mobile__vaults">
              {plan.vaults.map((vault) => {
                const href = vaultHref(plan, vault);
                const amount = vault.state === 'paid' ? vault.paid : vault.balance;
                const paidTime = vault.chain === 'base' ? basePaidAt : uniPaidAt;
                return (
                  <div key={vault.chain} className="pn-bp-mobile__card pn-bp-mobile__card--chain">
                    <ChainBadge chain={vault.chain} size="sm" />
                    <div className="pn-bp-mobile__vault-meta">
                      <strong>{networks[vault.chain].label}</strong>
                      <span className="mono num" title={amount !== null ? `${formatEther(amount)} ETH` : undefined}>
                        {vault.state === 'paid' && amount !== null ? paidAmount(amount) : amount !== null ? formatEth(amount) : vault.state === 'paid' ? 'Paid' : 'Waiting'}
                        {paidTime !== null ? ` · ${formatClock(paidTime * 1000)}` : ''}
                      </span>
                    </div>
                    {href && (
                      <a className="pn-bp-mobile__tx" href={href} target="_blank" rel="noreferrer" aria-label={`Inspect ${networks[vault.chain].label} payout`}>
                        <Check size={13} aria-hidden />
                        <ArrowUpRight size={13} aria-hidden />
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Concrete Situation Facts Strip */}
        <dl className="pn-settled__facts">
          <div>
            <dt>Total paid</dt>
            <dd className="pn-settled__fact-eth num" title={totalPaid !== null ? `${formatEther(totalPaid)} ETH` : undefined}>
              {totalPaid !== null && <EthMark size={14} />}
              <span>{totalPaid !== null ? formatEth(totalPaid) : 'Allocated'}</span>
            </dd>
          </div>
          <div>
            <dt>{allSettled ? 'Completed at' : 'Home payout at'}</dt>
            <dd className="num">{finalSettledAt !== null ? formatDateTime(finalSettledAt * 1000) : 'Recorded on-chain'}</dd>
          </div>
          <div>
            <dt>Claim opened by</dt>
            <dd>{byContacts ? `${plan.witnessCount} of 3 trusted contacts` : `Inactivity (${waitPhrase})`}</dd>
          </div>
          <div>
            <dt>Recipient status</dt>
            <dd>
              {deferredCount > 0
                ? `${deferredCount} deferred · needs withdrawal`
                : allSettled
                  ? `${recipientCount} of ${recipientCount} wallets paid`
                  : 'Base paid · Unichain waiting'}
            </dd>
          </div>
        </dl>
      </figure>

      <Disclosure summary="Timing and proof of life">
        <dl className="pn-stats">
          <div><dt>Last proof of life</dt><dd>{plan.lastAlive ? formatDateTime(plan.lastAlive * 1000) : 'Unavailable'}</dd></div>
          <div><dt>Waiting time</dt><dd>{waitPhrase}</dd></div>
          <div><dt>Review period</dt><dd>{reviewPhrase}</dd></div>
        </dl>
        <p className="pn-note">{proofOfLifeNote}</p>
      </Disclosure>
    </section>
  );
}
