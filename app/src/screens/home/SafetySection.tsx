// "What if something goes wrong?": the ways someone might cheat a plan and the ways automation might stall, on one
// stage. Pick a case: on the paddy water the event lands as a notice, Pusaka answers with the rule the contracts
// enforce, and the plan card shows the state that follows, in the same glass as the paddy scene above. Cheating
// ends in a stop, a stall ends with a way around. All cases share one grid cell, so the stage keeps its height.
import { useState, type CSSProperties } from 'react';
import {
  ArrowDownLeft, Ban, Boxes, Check, Clock3, Fingerprint, SquareStack, Unplug, UserX, WifiOff, type LucideIcon,
} from 'lucide-react';
import { Logo } from '../../components/Logo';
import { BASE } from '../../lib/asset';
import { SplitWords } from './motion';
import { useInView } from './useInView';
import './safety.css';

type Tone = 'stop' | 'ok' | 'wait';

interface Case {
  title: string;
  icon: LucideIcon;
  event: string;
  reply: string;
  card: { label: string; badge: string; tone: Tone; big?: string; unit?: string; line: string; meta: [string, string] };
}

const GROUPS: { title: string; kind: 'cheat' | 'stall'; cases: Case[] }[] = [
  {
    title: 'Someone tries to cheat',
    kind: 'cheat',
    cases: [
      {
        title: 'Someone sends you USDC',
        icon: ArrowDownLeft,
        event: '25 USDC arrived from 0x9f3c…41aa',
        reply: 'Only transfers you send count. Money sent to you does not restart the waiting time.',
        card: { label: 'Family plan', badge: 'Ignored', tone: 'stop', big: '142', unit: 'days left', line: 'The same as before the transfer.', meta: ['Counts', 'Outgoing transfers'] },
      },
      {
        title: 'A fake token reports activity',
        icon: Fingerprint,
        event: 'Transfer event from an unknown token, 0x51e0…c2d9',
        reply: 'Reactive only listens to the WETH and USDC contracts recorded when the plan was registered.',
        card: { label: 'Family plan', badge: 'Ignored', tone: 'stop', big: '142', unit: 'days left', line: 'The waiting time did not move.', meta: ['Watched tokens', 'WETH, USDC'] },
      },
      {
        title: 'A payout comes early or twice',
        icon: Clock3,
        event: 'Payout call on day 3 of a 7-day review',
        reply: 'The plan checks its own review deadline, state and revision. It pays once, after the review.',
        card: { label: 'Family plan', badge: 'Rejected', tone: 'stop', big: '4', unit: 'review days left', line: 'Nothing is paid before the review ends.', meta: ['Pays', 'Once, after review'] },
      },
      {
        title: 'A copycat poses as a plan',
        icon: SquareStack,
        event: 'Contract 0x7c1e…09fb says it is a Pusaka plan',
        reply: 'Reactive only schedules plans that were registered through the Pusaka registry on Base.',
        card: { label: 'Contract 0x7c1e…09fb', badge: 'Not scheduled', tone: 'stop', line: 'It never enters Reactive’s schedule.', meta: ['Registry', 'Pusaka on Base'] },
      },
    ],
  },
  {
    title: 'Automation stalls',
    kind: 'stall',
    cases: [
      {
        title: 'Reactive goes quiet',
        icon: WifiOff,
        event: 'The waiting time ended 2 hours ago, and Reactive hasn’t acted: no callback yet.',
        reply: 'Anyone, even an heir, can continue from the plan page: triggerPublic() now, finalizePublic() after review. Early or repeated calls change nothing.',
        card: { label: 'Family plan', badge: 'Countdown', tone: 'ok', big: '7', unit: 'review days left', line: 'Started from the plan page by anyone.', meta: ['Started with', 'triggerPublic()'] },
      },
      {
        title: 'The Unichain vault never appears',
        icon: Boxes,
        event: 'Plan registered on Base. No vault on Unichain yet.',
        reply: 'You can create the vault yourself with the same split. It lands at the address the plan fixed on Base.',
        card: { label: 'Unichain vault', badge: 'Created', tone: 'ok', line: 'The same split at the same address.', meta: ['Address', 'Fixed on Base'] },
      },
      {
        title: 'Reactive stops watching',
        icon: Unplug,
        event: 'Reactive stopped watching this plan: a subscription failed.',
        reply: 'Anyone can restart it with repairSubscriptions() on Reactive’s explorer. Calling it again changes nothing.',
        card: { label: 'Reactive', badge: 'Watching', tone: 'ok', line: 'The plan’s subscriptions are back.', meta: ['Restored with', 'repairSubscriptions()'] },
      },
      {
        title: 'An heir can’t receive',
        icon: UserX,
        event: 'Sending 2.4 ETH to Layla failed.',
        reply: 'The vault records the failed transfer. Layla can withdraw it later, to any address.',
        card: { label: 'Layla’s share', badge: 'Kept for Layla', tone: 'wait', big: '2.4', unit: 'ETH', line: 'Waiting for Layla to withdraw.', meta: ['Withdraw with', 'withdrawDeferred()'] },
      },
    ],
  },
];

const CASES = GROUPS.flatMap((g) => g.cases.map((c) => ({ ...c, kind: g.kind })));
// Where each group's cases start in CASES.
const STARTS = GROUPS.map((_, gi) => GROUPS.slice(0, gi).reduce((n, g) => n + g.cases.length, 0));
const TITLE = 'What if something goes wrong?';

function Badge({ tone, children }: { tone: Tone; children: string }) {
  const Icon = tone === 'stop' ? Ban : tone === 'ok' ? Check : Clock3;
  return <span className="pc__badge" data-tone={tone}><Icon aria-hidden /> {children}</span>;
}

export function SafetySection() {
  const [ref, seen] = useInView<HTMLElement>(0.12);
  const [active, setActive] = useState(0);

  return (
    <section ref={ref} className="lp-section sg" aria-labelledby="sg-title">
      <header className="lp-head">
        <h2 id="sg-title" className="lp-h2" aria-label={TITLE}><SplitWords text={TITLE} seen={seen} /></h2>
        <p className={`lp-sub fade-up${seen ? ' is-seen' : ''}`} style={{ animationDelay: '300ms' }}>
          Someone may try to keep a plan alive or rush its payout, and automation can stall. Pick a case to see how the
          plan protects itself, and what its contracts do.
        </p>
      </header>

      <div className={`sg-body fade-up${seen ? ' is-seen' : ''}`} style={{ animationDelay: '380ms' }}>
        <div className="sg-pick">
          {GROUPS.map((group, gi) => (
            <div key={group.kind} className="sg-group" role="group" aria-labelledby={`sg-${group.kind}`}>
              <p id={`sg-${group.kind}`} className="sg-group__title">{group.title}</p>
              <ul className="sg-list">
                {group.cases.map((c, ci) => {
                  const i = STARTS[gi] + ci;
                  return (
                    <li key={c.title}>
                      <button
                        type="button"
                        className="sg-case"
                        data-kind={group.kind}
                        aria-pressed={i === active}
                        aria-controls="sg-stage"
                        onClick={() => setActive(i)}
                      >
                        <span className="sg-case__mark" aria-hidden />
                        {c.title}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>

        <div id="sg-stage" className="sg-stage">
          <img className="sg-stage__photo" src={`${BASE}landing/paddy-scene.webp`} alt="" width={3600} height={1200} loading="lazy" decoding="async" />
          <div className="grain sg-stage__grain" aria-hidden />
          <div className="sg-scenes">
            {CASES.map((c, i) => {
              const Icon = c.icon;
              const on = seen && i === active;
              return (
                <div key={c.title} className={`sg-scene${on ? ' is-on' : ''}`} data-kind={c.kind} aria-hidden={!on} aria-live={on ? 'polite' : undefined}>
                  <p className="sg-event glass-water">
                    <span className="sg-event__icon"><Icon aria-hidden /></span>
                    <span>{c.event}</span>
                  </p>
                  <div className="pb sg-reply">
                    <div className="pb__from">
                      <span className="pb__avatar"><Logo size={16} /></span>
                      <span className="pb__name">Pusaka</span>
                    </div>
                    <p className="pb__text glass-water">{c.reply}</p>
                  </div>
                  <div className="pc glass-water sg-card" style={{ '--tilt': i % 2 ? '1.2deg' : '-1deg' } as CSSProperties}>
                    <div className="pc__top">
                      <span className="pc__label">{c.card.label}</span>
                      <Badge tone={c.card.tone}>{c.card.badge}</Badge>
                    </div>
                    {c.card.big && (
                      <p className="pc__big"><span className="num">{c.card.big}</span><span className="pc__unit">{c.card.unit}</span></p>
                    )}
                    <p className="pc__line">{c.card.line}</p>
                    <p className="pc__meta"><span>{c.card.meta[0]}</span><span className={`sg-meta${c.card.meta[1].endsWith('()') ? ' mono' : ''}`}>{c.card.meta[1]}</span></p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
