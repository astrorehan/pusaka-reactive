import { useEffect, useRef, useState } from 'react';

export function reducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** A number that counts toward its new value instead of jumping. Under reduced motion it jumps. */
export function useTween(value: number, duration = 650) {
  const [shown, setShown] = useState(value);
  const current = useRef(value);
  const still = reducedMotion();

  useEffect(() => {
    if (still || value === current.current) return;
    const from = current.current;
    const start = performance.now();
    let frame = requestAnimationFrame(function tick(time) {
      const t = Math.min(1, (time - start) / duration);
      current.current = t === 1 ? value : from + (value - from) * (1 - (1 - t) ** 3);
      setShown(current.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [value, duration, still]);

  return still ? value : shown;
}
