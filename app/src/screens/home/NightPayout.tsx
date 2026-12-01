import { useEffect, useRef } from 'react';

/** Fireflies over the night paddy: a few dozen soft points that drift and blink. Drawn only while on screen. */
export function Fireflies({ still }: { still: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let W = 0, H = 0;
    // seeded, so the night looks the same every visit
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const flies = Array.from({ length: 46 }, () => ({
      x: rnd(), y: 0.08 + rnd() * 0.84, r: 0.8 + rnd() * 1.5,
      ax: 0.012 + rnd() * 0.03, ay: 0.01 + rnd() * 0.02, fx: 0.05 + rnd() * 0.12, fy: 0.04 + rnd() * 0.1,
      ph: rnd() * Math.PI * 2, blink: 0.25 + rnd() * 0.6,
    }));
    function size() {
      W = c!.clientWidth; H = c!.clientHeight;
      c!.width = Math.round(W * dpr); c!.height = Math.round(H * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function draw(t: number) {
      ctx!.clearRect(0, 0, W, H);
      for (const f of flies) {
        const x = (f.x + Math.sin(t * f.fx + f.ph) * f.ax) * W;
        const y = (f.y + Math.cos(t * f.fy + f.ph) * f.ay) * H;
        const a = still ? 0.7 : 0.15 + 0.85 * Math.max(0, Math.sin(t * f.blink + f.ph)) ** 2;
        const halo = ctx!.createRadialGradient(x, y, 0, x, y, f.r * 7);
        halo.addColorStop(0, `rgba(226, 236, 120, ${0.42 * a})`);
        halo.addColorStop(1, 'rgba(226, 236, 120, 0)');
        ctx!.fillStyle = halo;
        ctx!.beginPath(); ctx!.arc(x, y, f.r * 7, 0, Math.PI * 2); ctx!.fill();
        ctx!.fillStyle = `rgba(250, 252, 205, ${a})`;
        ctx!.beginPath(); ctx!.arc(x, y, f.r, 0, Math.PI * 2); ctx!.fill();
      }
    }
    let frame = 0;
    let on = false;
    const loop = (now: number) => { draw(now / 1000); frame = on ? requestAnimationFrame(loop) : 0; };
    const io = new IntersectionObserver(([e]) => {
      on = e.isIntersecting && !still && !document.hidden;
      if (on && !frame) frame = requestAnimationFrame(loop);
      if (still) draw(0);
    });
    const ro = new ResizeObserver(() => { size(); draw(performance.now() / 1000); });
    size();
    draw(0);
    io.observe(c);
    ro.observe(c);
    return () => { on = false; cancelAnimationFrame(frame); io.disconnect(); ro.disconnect(); };
  }, [still]);
  return <canvas ref={canvas} className="np__flies" aria-hidden />;
}
