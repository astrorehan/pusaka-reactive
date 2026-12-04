import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router-dom';
import { ExternalLink, Menu, Moon, Sun, X } from 'lucide-react';
import { Logo } from './Logo';
import { Popover } from './Popover';
import { Scrollbar } from './Scrollbar';
import { DockNav } from './DockNav';
import { DocsLink } from './DocsLink';
import { WalletButton } from './WalletButton';
import { usePillFx } from './pillFx';
import { HELP_PATH, helpPath, REPO_URL } from '../lib/links';
import { APP_ORIGIN, onDocsHost } from '../lib/site';
import { useTheme } from '../lib/useTheme';
import './shell.css';

function PhoneMenu({ dark, onToggleTheme }: { dark: boolean; onToggleTheme: () => void }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();

  return (
    <div className="phone-menu">
      <button ref={trigger} type="button" className="icon-btn" aria-expanded={open} aria-controls={id}
        aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen(!open)}>
        <span className="icon-swap" data-on={!open || undefined} aria-hidden><Menu /></span>
        <span className="icon-swap" data-on={open || undefined} aria-hidden><X /></span>
      </button>
      <Popover id={id} open={open} onClose={() => setOpen(false)} anchorRef={trigger} align="end" label="Menu" className="phone-menu__panel">
        <nav aria-label="Main">
          <ul className="menu-list">
            <li><DocsLink nav className="menu-item">Docs</DocsLink></li>
            <li><NavLink to="/demo" className="menu-item">Demo</NavLink></li>
            <li><NavLink to="/plan" className="menu-item">Find a plan</NavLink></li>
            <li><NavLink to="/new" className="menu-item">Create a plan</NavLink></li>
            <li><NavLink to={HELP_PATH} className="menu-item">Help</NavLink></li>
            <li><a href={REPO_URL} target="_blank" rel="noreferrer" className="menu-item">GitHub <ExternalLink aria-hidden className="menu-item__ext" /></a></li>
          </ul>
        </nav>
        <div className="menu-sep" />
        <button type="button" role="switch" aria-checked={dark} className="menu-item menu-item--switch" onClick={onToggleTheme}>
          <Moon aria-hidden className="menu-item__icon" /> Dark theme
          <span className="switch" aria-hidden><span className="switch__thumb" /></span>
        </button>
      </Popover>
    </div>
  );
}

export function AppShell() {
  const location = useLocation();
  const { dark, toggle } = useTheme();
  const shellRef = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const headerSlot = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLElement>(null);
  // On docs.pusaka.space "/" is the docs, not the landing page.
  const home = !onDocsHost && location.pathname === '/';
  usePillFx();

  // On the home page, dock the header seamlessly into a floating frosted pill the exact pixel it reaches top: 12px.
  useLayoutEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;
    if (!home) {
      shell.removeAttribute('data-scrolled');
      return;
    }

    const sync = () => {
      const slot = headerSlot.current;
      const docked = slot ? slot.getBoundingClientRect().top <= 12 : window.scrollY > 44;
      if (docked) shell.setAttribute('data-scrolled', 'true');
      else shell.removeAttribute('data-scrolled');
    };

    sync();
    window.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync, { passive: true });

    const slot = headerSlot.current;
    const io =
      slot && 'IntersectionObserver' in window
        ? new IntersectionObserver(sync, { rootMargin: '-12px 0px 0px 0px', threshold: [0, 0.98, 1] })
        : null;
    if (slot && io) io.observe(slot);

    return () => {
      window.removeEventListener('scroll', sync);
      window.removeEventListener('resize', sync);
      io?.disconnect();
    };
  }, [home]);

  // Publish the height of everything above <main>, so a screen can fill the first view exactly.
  useLayoutEffect(() => {
    const el = top.current;
    if (!el) return;
    const set = () => document.documentElement.style.setProperty('--shell-top', `${Math.round(el.getBoundingClientRect().height)}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => {
      ro.disconnect();
      document.documentElement.style.removeProperty('--shell-top');
    };
  }, []);

  return (
    <div ref={shellRef} className={`shell${home ? ' shell--home' : ''}`}>
      <a className="skip-link" href="#main" onClick={(event) => {
        event.preventDefault();
        main.current?.focus({ preventScroll: true });
        main.current?.scrollIntoView();
      }}>Skip to content</a>
      <div ref={top} className="shell__top">
        <div ref={headerSlot} className="header-slot">
          <header className="header">
            <div className="header__start">
              {onDocsHost ? (
                <a href={APP_ORIGIN + '/'} className="brand" aria-label="Pusaka home">
                  <Logo size={26} />
                  <span className="brand__name">Pusaka</span>
                </a>
              ) : (
                <Link to="/" className="brand" aria-label="Pusaka home">
                  <Logo size={26} />
                  <span className="brand__name">Pusaka</span>
                </Link>
              )}
              <Link to={helpPath('test-mode')} className="testnet-badge" title="Test networks: free test money with no real value. Tap to learn more.">Testnets</Link>
            </div>
            <DockNav />
            <div className="header__actions">
              <button
                type="button"
                className="icon-btn header__theme"
                onClick={toggle}
                aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
              >
                <span className="icon-swap" data-on={!dark || undefined} aria-hidden><Moon /></span>
                <span className="icon-swap" data-on={dark || undefined} aria-hidden><Sun /></span>
              </button>
              <PhoneMenu key={`menu-${location.key}`} dark={dark} onToggleTheme={toggle} />
              <WalletButton key={`wallet-${location.key}`} pill={home} />
            </div>
          </header>
        </div>
      </div>
      <main id="main" ref={main} className="main" tabIndex={-1}>
        <Outlet />
      </main>
      {/* A new page starts at the top; Back and Forward return to where the reader was. */}
      <ScrollRestoration />
      <Scrollbar />
    </div>
  );
}
