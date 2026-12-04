import { Check } from 'lucide-react';
import type { PlanStatus } from '../../lib/pusaka/types';
import { countdown } from './time';
import './ring.css';

interface Props {
  status: PlanStatus;
  secondsLeft: number;
  periodSeconds: number;
  settled?: boolean;
}

const R = 100;
const C = 2 * Math.PI * R;

export function CountdownRing({ status, secondsLeft, periodSeconds, settled }: Props) {
  const running = status === 'active' || status === 'review';
  const fraction = running ? Math.min(1, Math.max(0, secondsLeft / Math.max(1, periodSeconds))) : status === 'distributed' ? 1 : 0;
  const cd = countdown(secondsLeft);
  const next = status === 'review' ? 'until the heirs are paid (review period)' : 'until the waiting time ends';
  const tone = status === 'review' ? 'warn' : !running && status !== 'distributed' ? 'off' : 'ok';
  const label = running
    ? secondsLeft > 0 ? `${cd.phrase} left ${next}` : 'Waiting for Reactive'
    : status === 'distributed' ? settled ? 'Payout complete' : 'Home payout complete' : status === 'closed' ? 'Plan closed' : 'Status unavailable';

  return (
    <div className={`ring ring--${tone}`} role="img" aria-label={label}>
      <svg className="ring__svg" viewBox="0 0 220 220" aria-hidden>
        <circle className="ring__track" cx="110" cy="110" r={R} />
        {fraction > 0 && (
          <circle className="ring__arc" cx="110" cy="110" r={R} strokeDasharray={`${C} ${C}`}
            strokeDashoffset={C * (1 - fraction)} transform="rotate(-90 110 110)" />
        )}
      </svg>
      <div className="ring__centre" aria-hidden>
        {running && secondsLeft > 0 ? (
          <>
            <span className="ring__value num">{cd.value}</span>
            <span className="ring__unit">{cd.unit}</span>
            {cd.rest && <span className="ring__rest num">{cd.rest}</span>}
          </>
        ) : (
          <>
            {status === 'distributed' && <span className="ring__check"><Check aria-hidden /></span>}
            <span className="ring__unit ring__unit--strong">{label}</span>
          </>
        )}
      </div>
    </div>
  );
}
