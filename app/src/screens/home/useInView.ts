// Scroll-reveal and typography motion helpers for the landing page.
// Uses IntersectionObserver for one-time reveals.
import { useEffect, useRef, useState } from 'react';

export function useInView<T extends Element>(threshold = 0.02) {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window);
  });

  useEffect(() => {
    if (seen) return;
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setSeen(true);
          io.disconnect();
        }
      },
      { threshold, rootMargin: '0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [seen, threshold]);

  return [ref, seen] as const;
}
