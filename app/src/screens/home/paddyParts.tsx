import { useMemo, useState } from 'react';
import { Check, Clock3, Hand } from 'lucide-react';
import { Logo } from '../../components/Logo';
import { formatDay } from '../plan/time';
import { HEIR_NAMES, POT } from './payoutHeirs';

const DAY_MS = 86_400_000;
const LEFT_DAYS = 142;
const PERIOD_DAYS = 180;

/** Pusaka's quiet reminder, like a message beside the plan. */
export function PlanBubble({ glass = 'glass-water' }: { glass?: string }) {
  return (
    <div className="pb">
      <div className="pb__from">
        <span className="pb__avatar"><Logo size={16} /></span>
        <span className="pb__name">Pusaka</span>
      </div>
      <p className={`pb__text ${glass}`}>
        Your plan has {LEFT_DAYS} days left. An outgoing watched token transfer or a check-in restarts it.
      </p>
    </div>
  );
}

/** A working preview: "I'm still here" restarts the waiting time; nothing is sent. Money never animates. */
export function ScenePlanCard({ glass = 'glass-water' }: { glass?: string }) {
  const [restarted, setRestarted] = useState(false);
  const days = restarted ? PERIOD_DAYS : LEFT_DAYS;
  const [now] = useState(() => Date.now());
  const deadline = useMemo(() => formatDay(now + days * DAY_MS), [now, days]);
  const note = restarted ? 'Waiting time restarted in this preview.' : '';

  return (
    <div className={`pc ${glass}`}>
      <div className="pc__top">
        <span className="pc__label">Family plan</span>
        <span className="pc__badge" data-tone={restarted ? 'ok' : 'wait'}>
          {restarted ? <Check aria-hidden /> : <Clock3 aria-hidden />}
          {restarted ? 'Restarted' : 'Waiting'}
        </span>
      </div>
      <p className="pc__big">
        <span className="num">{days}</span>
        <span className="pc__unit">days left</span>
      </p>
      <p className="pc__line">
        After review, {HEIR_NAMES} can receive <b className="num">{POT}</b>.
      </p>
      <p className="pc__meta">
        <span>6-month waiting time</span>
        <span className="num">About {deadline}</span>
      </p>
      <div className="pc__actions">
        <button type="button" className="pc__btn pc__btn--primary" onClick={() => { setRestarted(true); }}>
          {restarted ? <Check aria-hidden /> : <Hand aria-hidden />} I’m still here
        </button>
      </div>
      <p className="pc__note" role="status">{note}</p>
    </div>
  );
}
