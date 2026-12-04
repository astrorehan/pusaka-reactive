// Small motion pieces shared by the app and the demo, so state changes move instead of jumping.
// Every one of them is a no-op under prefers-reduced-motion (see motion.css).
import { useLayoutEffect, useRef, type CSSProperties, type ElementType, type ReactNode } from 'react';
import { reducedMotion, useTween } from './useTween';
import './motion.css';

const SELECTED = ':scope > [aria-pressed="true"], :scope > [aria-selected="true"], :scope > [aria-checked="true"], :scope > [aria-current="step"]';

/**
 * A pill that slides to whichever direct child of its parent is pressed, selected, checked or current.
 * Drop it in as the first child of a segmented control; the parent's own CSS styles `.seg-thumb`.
 */
export function SegThumb() {
  const thumb = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const pill = thumb.current;
    const group = pill?.parentElement;
    if (!pill || !group) return;
    group.setAttribute('data-thumbed', '');

    const place = () => {
      const target = group.querySelector<HTMLElement>(SELECTED);
      if (!target) { pill.removeAttribute('data-on'); return; }
      pill.style.transform = `translate(${target.offsetLeft}px, ${target.offsetTop}px)`;
      pill.style.width = `${target.offsetWidth}px`;
      pill.style.height = `${target.offsetHeight}px`;
      pill.setAttribute('data-on', '');
    };
    place();
    const ready = requestAnimationFrame(() => pill.setAttribute('data-ready', ''));

    const resize = new ResizeObserver(place);
    resize.observe(group);
    for (const child of group.children) resize.observe(child);
    const mutate = new MutationObserver(place);
    mutate.observe(group, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-pressed', 'aria-selected', 'aria-checked', 'aria-current'] });
    return () => {
      cancelAnimationFrame(ready);
      resize.disconnect();
      mutate.disconnect();
      group.removeAttribute('data-thumbed');
    };
  }, []);

  return <span className="seg-thumb" ref={thumb} aria-hidden />;
}

/** Re-mounts its content whenever `k` changes, so a new label, status or value fades in instead of snapping. */
export function Swap({ k, as: Tag = 'span', className, style, children }: {
  k: string | number | boolean | null | undefined;
  as?: ElementType;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return <Tag key={String(k)} className={className ? `swap ${className}` : 'swap'} style={style}>{children}</Tag>;
}

export function Tween({ value, format, duration }: { value: number; format: (value: number) => string; duration?: number }) {
  return <>{format(useTween(value, duration))}</>;
}

/**
 * Glides its own height to fit the content, so a step, tab or section that grows or shrinks never jumps.
 * It clips only while it moves, so focus rings stay whole at rest.
 */
export function AutoHeight({ children, className }: { children: ReactNode; className?: string }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const box = outer.current;
    const content = inner.current;
    if (!box || !content) return;
    let ready = false;
    const fit = () => {
      const next = `${content.offsetHeight}px`;
      if (box.style.height === next) return;
      if (ready && !reducedMotion()) box.setAttribute('data-moving', '');
      box.style.height = next;
    };
    const settle = (event: TransitionEvent) => {
      if (event.target === box && event.propertyName === 'height') box.removeAttribute('data-moving');
    };
    fit();
    const arm = requestAnimationFrame(() => { ready = true; });
    const observer = new ResizeObserver(fit);
    observer.observe(content);
    box.addEventListener('transitionend', settle);
    box.addEventListener('transitioncancel', settle);
    return () => {
      cancelAnimationFrame(arm);
      observer.disconnect();
      box.removeEventListener('transitionend', settle);
      box.removeEventListener('transitioncancel', settle);
    };
  }, []);

  return (
    <div className={className ? `auto-height ${className}` : 'auto-height'} ref={outer}>
      <div className="auto-height__inner" ref={inner}>{children}</div>
    </div>
  );
}
