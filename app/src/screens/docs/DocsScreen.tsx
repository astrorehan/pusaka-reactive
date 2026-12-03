import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { HomeFooter } from '../home/HomeFooter';
import { Blueprint } from './Blueprint';
import { idFromHash } from './chapters';
import { Contents } from './Contents';
import { LoopExplorer } from './LoopExplorer';
import { PlanAnatomy } from './PlanAnatomy';
import { Reader } from './Reader';
import { StoryLine } from './StoryLine';
import './docs.css';

/**
 * The router's ScrollRestoration scrolls to the hash as the page renders. Fonts can still move the target a little
 * after that, so keep it in place for a moment, unless the router restored an older scroll position instead or the
 * reader has started scrolling.
 */
function useHashSettle() {
  const { hash, key } = useLocation();
  useEffect(() => {
    const id = idFromHash(hash);
    const target = id ? document.getElementById(id) : null;
    if (!target) return;
    const offset = () => target.getBoundingClientRect().top - (parseFloat(getComputedStyle(target).scrollMarginTop) || 0);
    if (Math.abs(offset()) > 4) return;
    let live = true;
    const settle = () => { if (live && Math.abs(offset()) > 2) target.scrollIntoView(); };
    const stop = () => { live = false; };
    document.fonts?.ready.then(() => requestAnimationFrame(settle));
    const timers = [250, 800].map((ms) => window.setTimeout(settle, ms));
    const events = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const;
    events.forEach((name) => window.addEventListener(name, stop, { passive: true }));
    return () => {
      stop();
      timers.forEach((timer) => window.clearTimeout(timer));
      events.forEach((name) => window.removeEventListener(name, stop));
    };
  }, [hash, key]);
}

export function DocsScreen() {
  useEffect(() => { document.title = 'Docs · Pusaka'; }, []);
  useHashSettle();

  return (
    <>
      <div className="docs enter">
        <div className="docs-top">
          <header className="docs-hero" aria-labelledby="docs-title">
            <p className="docs-kicker">/ Pusaka · the docs</p>
            <h1 className="docs-display" id="docs-title">Set it up once. Reactive does the rest.</h1>
            <div className="docs-hero__bar">
              <p className="docs-lead">
                You sign one transaction on Base. Reactive watches your wallet on Base and Unichain, opens a claim if you
                go quiet, and pays your heirs on both chains. Pick a loop below to see which chain starts it, what
                Reactive does, and what the plan checks.
              </p>
              <Link className="docs-quicklink" to="/demo">New here? Watch the live demo <ArrowRight aria-hidden /></Link>
            </div>
          </header>
          <LoopExplorer />
        </div>
        <StoryLine />
        <Contents />
        <PlanAnatomy />
        <Blueprint />
        <Reader />
      </div>
      <HomeFooter />
    </>
  );
}
