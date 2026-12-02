import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router-dom';
import { ExternalLink, Menu, Moon, Sun, Unplug, Wallet, X } from 'lucide-react';
import { useConnection, useDisconnect } from 'wagmi';
import { Logo } from './Logo';
import { Button } from './Button';
import { Banner } from './Banner';
import { CopyButton } from './CopyButton';
import { Popover } from './Popover';
import { Scrollbar } from './Scrollbar';
import { useMedia } from './useMedia';
import { DockNav } from './DockNav';
import { WalletChoices } from './WalletChoices';
import { usePillFx } from './pillFx';
import { REPO_URL } from './banner-config';
import { shortAddress } from '../lib/format';
import { applyTheme, getTheme, type Theme } from '../lib/theme';
import './shell.css';

const NARROW = '(max-width: 479.98px)';

function useThemeState() {
  const [theme, setTheme] = useState<Theme>(getTheme());
  const systemDark = useMedia('(prefers-color-scheme: dark)');
  const dark = theme === 'dark' || (theme === 'system' && systemDark);
  function toggle() {
    const next: Theme = dark ? 'light' : 'dark';
    applyTheme(next);
    setTheme(next);
  }
  return { dark, toggle };
}

function WalletButton({ pill }: { pill: boolean }) {
  const { address, chain, connector } = useConnection();
  const disconnect = useDisconnect();
  const narrow = useMedia(NARROW);
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  return (
    <div className="wallet">
      <Button ref={trigger} type="button" variant="secondary"
        className={`wallet-btn${address ? ' wallet-btn--on' : ''}${pill ? ' pill-fx' : ''}`}
        icon={<Wallet />} aria-expanded={open} aria-controls={id}
        aria-label={address ? 'Show connected wallet' : 'Connect wallet'} onClick={() => setOpen(!open)}>
        {address ? <span className="mono">{narrow ? `…${address.slice(-4)}` : shortAddress(address)}</span> : narrow ? 'Connect' : 'Connect wallet'}
      </Button>
      <Popover id={id} open={open} onClose={() => setOpen(false)} anchorRef={trigger} align="end" label="Wallet" className="wallet-popover">
        {address ? (
          <div className="wallet-panel">
            <p className="wallet-panel__head">
              <span className="wallet-panel__dot" aria-hidden />
              <strong>{connector?.name ?? 'Connected wallet'}</strong>
            </p>
            <div className="wallet-panel__addr">
              <span className="mono" title={address}>{shortAddress(address, 12, 8)}</span>
              <CopyButton value={address} label="Copy your wallet address" />
            </div>
            <p className="muted wallet-panel__help">{chain?.name ?? 'Select Base Sepolia or Unichain Sepolia for transactions.'}</p>
            <Link className="wallet-panel__plan" to="/plan">Find my plan</Link>
            <Button type="button" variant="secondary" block icon={<Unplug />}
              onClick={() => { disconnect.mutate(); setOpen(false); }}>Disconnect</Button>
          </div>
        ) : <WalletChoices />}
      </Popover>
    </div>
  );
}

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
            <li><NavLink to="/how-it-works" className="menu-item">How it works</NavLink></li>
            <li><NavLink to="/demo" className="menu-item">Demo</NavLink></li>
            <li><NavLink to="/plan" className="menu-item">Find a plan</NavLink></li>
            <li><NavLink to="/new" className="menu-item">Create a plan</NavLink></li>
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
  const { dark, toggle } = useThemeState();
  const shellRef = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const headerSlot = useRef<HTMLDivElement>(null);
  const home = location.pathname === '/';
  const workspace = /^\/(?:new|demo|plan|heir)(?:\/|$)/.test(location.pathname);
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
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={shellRef} className={`shell${home ? ' shell--home' : workspace ? ' shell--workspace' : ''}`}>
      <a className="skip-link" href="#main">Skip to content</a>
      <div ref={top} className="shell__top">
        <Banner />
        <div ref={headerSlot} className="header-slot">
          <header className="header">
            <div className="header__start">
              <Link to="/" className="brand" aria-label="Pusaka home">
                <Logo size={26} />
                <span className="brand__name">Pusaka</span>
              </Link>
              <span className="testnet-badge">Testnets</span>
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
      <main id="main" className="main" tabIndex={-1}>
        <Outlet />
      </main>
      {/* A new page starts at the top; Back and Forward return to where the reader was. */}
      <ScrollRestoration />
      <Scrollbar />
    </div>
  );
}
