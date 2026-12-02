import type { InputHTMLAttributes, ReactNode } from 'react';
import { CircleAlert } from 'lucide-react';
import { fieldId } from './model';
interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'id'> {
  fkey: string;
  label: ReactNode;
  value: string;
  onValue(v: string): void;
  error?: string | null;
  suffix?: ReactNode;
  trailing?: ReactNode;
  mono?: boolean;
}

export function Field({ fkey, label, value, onValue, error, suffix, trailing, mono, ...rest }: FieldProps) {
  const id = fieldId(fkey);
  const msgId = `${id}-msg`;
  return (
    <div className="cr-field">
      <label htmlFor={id} className="cr-field__label">{label}</label>
      <div className={`cr-input${error ? ' cr-input--error' : ''}`}>
        <input
          id={id}
          className={mono ? 'mono' : undefined}
          value={value}
          onChange={(e) => onValue(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? msgId : undefined}
          {...rest}
        />
        {suffix && <span className="cr-input__suffix" aria-hidden>{suffix}</span>}
        {trailing}
      </div>
      {error && (
        <p id={msgId} className="cr-field__error"><CircleAlert aria-hidden />{error}</p>
      )}
    </div>
  );
}
