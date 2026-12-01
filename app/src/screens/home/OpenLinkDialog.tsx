import { useId, useRef, useState, type FormEvent, type RefObject } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/Button';
import { Sheet } from '../../components/Sheet';
import { readPlanLink } from '../../lib/pusaka/paths';
import './open-link-dialog.css';

export function PlanLinkForm({ onOpen, inputRef }: { onOpen(path: string): void; inputRef?: RefObject<HTMLInputElement | null> }) {
  const id = useId();
  const [value, setValue] = useState('');
  const [error, setError] = useState(false);

  function submit(event: FormEvent) {
    event.preventDefault();
    const path = readPlanLink(value);
    if (path) onOpen(path);
    else setError(true);
  }

  return (
    <form className="olink__form" onSubmit={submit}>
      <label className="olink__label" htmlFor={id}>Plan link or contract address</label>
      <input ref={inputRef} className="olink__input" id={id} value={value} placeholder="https://… or 0x…" autoCapitalize="off" autoComplete="off"
        spellCheck={false} aria-invalid={error || undefined} aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => { setValue(event.target.value); setError(false); }} />
      {error && <p id={`${id}-error`} className="olink__error" role="alert">Enter a Pusaka plan link or a valid EVM address.</p>}
      <Button type="submit" block size="lg">Open plan</Button>
    </form>
  );
}

export function OpenLinkDialog({ open, onClose }: { open: boolean; onClose(): void }) {
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  return (
    <Sheet open={open} onClose={onClose} title="Open a plan link" size="sm" initialFocus={input}>
      <PlanLinkForm inputRef={input} onOpen={(path) => { onClose(); void navigate(path); }} />
    </Sheet>
  );
}
