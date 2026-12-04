import { useEffect, useLayoutEffect } from 'react';
import { Link, useLocation, useNavigationType } from 'react-router-dom';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { ButtonLink } from '../../components/Button';
import { REPO_URL } from '../../lib/links';
import { HomeFooter } from '../home/HomeFooter';
import { Blueprint } from './Blueprint';
import { idFromHash } from './chapters';
import { Contents } from './Contents';
import { LoopExplorer } from './LoopExplorer';
import { PlanAnatomy } from './PlanAnatomy';
import { Reader } from './Reader';
import { StoryLine } from './StoryLine';
import './docs.css';

/** True when this page was loaded by a reload or by Back or Forward from another site. */
function restoredDocument() {
  const entry = performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined;
  return entry?.type === 'reload' || entry?.type === 'back_forward';
}

/**
 * The router's ScrollRestoration scrolls to the hash as the page renders. Web fonts arrive after that and can move the
 * target by tens of pixels, so keep it in place for a few seconds, unless the router restored an older scroll position
 * instead or the reader has started scrolling.
 */
function useHashSettle() {
  const { hash, key } = useLocation();
  const navigationType = useNavigationType();
  useLayoutEffect(() => {
    const id = idFromHash(hash);
    // After a reload the router puts back the reader's own position, a moment after its first scroll to the hash.
    if (!id || (navigationType === 'POP' && restoredDocument())) return;
    let live = true;
    let target: HTMLElement | null = null;
    const offset = (el: HTMLElement) => el.getBoundingClientRect().top - (parseFloat(getComputedStyle(el).scrollMarginTop) || 0);
    const settle = () => { if (live && target && Math.abs(offset(target)) > 2) target.scrollIntoView(); };
    const stop = () => { live = false; };
    const timers: number[] = [];
    const events = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const;
    // A microtask runs once this commit is done: after the router's scroll, before a font can move anything.
    queueMicrotask(() => {
      if (!live) return;
      target = document.getElementById(id);
      // Only hold a target the router scrolled to. Back and Forward inside the app restore an older position instead.
      if (!target || Math.abs(offset(target)) > 4) return;
      document.fonts?.ready.then(() => requestAnimationFrame(settle));
      document.fonts?.addEventListener('loadingdone', settle);
      timers.push(...[250, 800, 1600].map((ms) => window.setTimeout(settle, ms)), window.setTimeout(stop, 4000));
      events.forEach((name) => window.addEventListener(name, stop, { passive: true }));
    });
    return () => {
      stop();
      timers.forEach((timer) => window.clearTimeout(timer));
      document.fonts?.removeEventListener('loadingdone', settle);
      events.forEach((name) => window.removeEventListener(name, stop));
    };
  }, [hash, key, navigationType]);
}

/** The way out of the docs: make a plan, watch the demo, or read the code. */
function TryIt() {
  return (
    <section className="docs-try" aria-labelledby="try-title">
      <div className="docs-try__copy">
        <p className="docs-kicker">/ Try it</p>
        <h2 className="docs-heading" id="try-title">Make a plan on testnet, or watch one run first.</h2>
        <p>The demo plays a whole plan in your browser. A real plan needs test ETH on Base Sepolia and one transaction.</p>
      </div>
      <div className="docs-try__btns">
        <ButtonLink to="/new" size="lg" className="pill-fx btn--gold-shine">Create a plan <ArrowRight aria-hidden /></ButtonLink>
        <ButtonLink to="/demo" variant="secondary" size="lg" className="pill-fx">Watch the demo</ButtonLink>
        <ButtonLink href={REPO_URL} external variant="ghost" size="lg">GitHub <ArrowUpRight aria-hidden /></ButtonLink>
      </div>
    </section>
  );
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
        <TryIt />
      </div>
      <HomeFooter />
    </>
  );
}
