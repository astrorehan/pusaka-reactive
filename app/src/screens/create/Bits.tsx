// Small pieces used across the create flow.
import type { ReactNode } from 'react';
import { Swap } from '../../components/Motion';
import { CircleAlert, Info, Minus, Plus } from 'lucide-react';

export function Notice({ tone = 'info', title, children, action }: { tone?: 'info' | 'danger'; title?: ReactNode; children?: ReactNode; action?: ReactNode }) {
  const Icon = tone === 'danger' ? CircleAlert : Info;
  return (
    <div className={`cr-notice cr-notice--${tone}`}>
      <Icon className="cr-notice__icon" aria-hidden />
      <div className="cr-notice__body">
        {title && <p className="cr-notice__title">{title}</p>}
        {children && <div className="cr-notice__text">{children}</div>}
        {action && <div className="cr-notice__action">{action}</div>}
      </div>
    </div>
  );
}

/** A plus/minus counter, 44 px targets. */
export function Stepper({ label, one, value, min = 0, max, onValue, sub, id }: { label: string; one: string; value: number; min?: number; max: number; onValue(n: number): void; sub?: string; id: string }) {
  return (
    <div className="cr-row" role="group" aria-labelledby={id}>
      <div className="cr-row__text">
        <span id={id} className="cr-row__label">{label}</span>
        {sub && <span className="cr-row__sub">{sub}</span>}
      </div>
      <div className="cr-stepper">
        <button type="button" onClick={() => onValue(value - 1)} disabled={value <= min} aria-label={`One ${one} fewer`}>
          <Minus aria-hidden />
        </button>
        <output className="num" aria-live="polite" aria-label={`${label}: ${value}`}><Swap k={value}>{value}</Swap></output>
        <button type="button" onClick={() => onValue(value + 1)} disabled={value >= max} aria-label={`One more ${one}`}>
          <Plus aria-hidden />
        </button>
      </div>
    </div>
  );
}

/** An on/off switch row. */
export function Toggle({ label, checked, onChange, sub }: { label: string; checked: boolean; onChange(v: boolean): void; sub?: string }) {
  return (
    <label className="cr-row cr-row--toggle">
      <span className="cr-row__text">
        <span className="cr-row__label">{label}</span>
        {sub && <span className="cr-row__sub">{sub}</span>}
      </span>
      <input type="checkbox" role="switch" className="cr-switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}
