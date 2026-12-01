import { ChevronLeft } from 'lucide-react';
import type { Step } from './model';

const STEPS = ['Heirs', 'Timing & contacts', 'Review & fund'] as const;

interface Props {
  step: Step;
  /** go back to an earlier step */
  onStep(s: Step): void;
  onBack?: () => void;
}

/** "Back" and "Step 2 of 3", then three segments. Done steps can be tapped to go back. */
export function Progress({ step, onStep, onBack }: Props) {
  return (
    <div className="cr-progress">
      <div className="cr-progress__top">
        {onBack ? (
          <button type="button" className="cr-back" onClick={onBack}>
            <ChevronLeft aria-hidden />Back
          </button>
        ) : <span />}
        <span className="cr-progress__count num">
          Step {step} of {STEPS.length}
        </span>
      </div>
      <ol className="cr-progress__steps" aria-label="Progress">
        {STEPS.map((label, i) => {
          const n = (i + 1) as Step;
          const state = n < step ? 'done' : n === step ? 'current' : 'todo';
          const canGo = n < step && !!onBack;
          return (
            <li key={label} className={`cr-progress__step cr-progress__step--${state}`} aria-current={state === 'current' ? 'step' : undefined}>
              {canGo ? (
                <button type="button" onClick={() => onStep(n)} aria-label={`Go back to ${label}`}>
                  <span className="cr-progress__bar" />
                  <span className="cr-progress__label">{label}</span>
                </button>
              ) : (
                <span className="cr-progress__item">
                  <span className="cr-progress__bar" />
                  <span className="cr-progress__label">{label}</span>
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
