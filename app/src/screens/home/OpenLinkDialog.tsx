import { useId, useRef, useState, type FormEvent, type RefObject } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileUp } from 'lucide-react';
import { Button } from '../../components/Button';
import { Sheet } from '../../components/Sheet';
import { readPlanLink } from '../../lib/pusaka/paths';
import './open-link-dialog.css';

export function PlanLinkForm({ onOpen, inputRef }: { onOpen(path: string): void; inputRef?: RefObject<HTMLInputElement | null> }) {
  const id = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState('');
  const [error, setError] = useState('');

  function submit(event: FormEvent) {
    event.preventDefault();
    const path = readPlanLink(value);
    if (path) onOpen(path);
    else setError('Enter a Pusaka plan link (https://…) or a plan ID: 0x followed by 40 letters and numbers.');
  }

  async function openFile(file?: File) {
    if (!file) return;
    setError('');
    try {
      if (file.size > 8_192) throw new Error();
      const [link] = (await file.text()).trim().split(/\r?\n/);
      const path = readPlanLink(link);
      if (!path) throw new Error();
      onOpen(path);
    } catch { setError('Choose the pusaka-plan.txt file you downloaded, or paste the link above.'); }
  }

  return (
    <form className="olink__form" onSubmit={submit}>
      <label className="olink__label" htmlFor={id}>Plan link or plan ID (0x…)</label>
      <input ref={inputRef} className="olink__input" id={id} value={value} placeholder="https://… or 0x…" autoCapitalize="off" autoComplete="off"
        spellCheck={false} aria-invalid={!!error || undefined} aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => { setValue(event.target.value); setError(''); }} />
      {error && <p id={`${id}-error`} className="olink__error" role="alert">{error}</p>}
      <Button type="submit" block size="lg">Open plan</Button>
      <Button type="button" variant="ghost" block icon={<FileUp />} onClick={() => fileRef.current?.click()}>Open a saved link file (.txt)</Button>
      <input ref={fileRef} type="file" accept=".txt,text/plain" hidden onChange={(event) => {
        void openFile(event.target.files?.[0]);
        event.target.value = '';
      }} />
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
