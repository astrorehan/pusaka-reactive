import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link, ScrollRestoration, useLocation, useMatch, useMatches } from 'react-router-dom';
import {
  ArrowUpRight, BookOpen, ChevronRight, FlaskConical, History, Inbox, LifeBuoy, Menu, Moon,
  PanelLeftClose, PanelLeftOpen, Plus, Search, ShieldCheck, Sun, X,
} from 'lucide-react';
import { DocsLink } from '../../components/DocsLink';
import { Logo } from '../../components/Logo';
import { WalletButton } from '../../components/WalletButton';
import { useMedia } from '../../components/useMedia';
import { HELP_PATH, helpPath } from '../../lib/links';
import { activityPath } from '../../lib/pusaka/paths';
import { useTheme } from '../../lib/useTheme';
import './workspace-theme.css';
import './workspace-layout.css';
import './workspace.css';

const FOLD_KEY = 'pusaka.workspace.folded';
const WORKSPACE_HOME = '/my-plan';
const NAVIGATION = [
  { path: WORKSPACE_HOME, title: 'My plan', short: 'My plan', icon: ShieldCheck },
  { path: '/new', title: 'Create a plan', short: 'Create', icon: Plus },
  { path: '/plan', title: 'Find a plan', short: 'Find', icon: Search },
  { path: '/for-me', title: 'Plans for me', short: 'For me', icon: Inbox },
  { path: '/activity', title: 'Activity', short: 'Activity', icon: History },
] as const;

function preference(key: string) {
  try { return localStorage.getItem(key); }
  catch { return null; }
}

function remember(key: string, value: string) {
  try { localStorage.setItem(key, value); }
  catch { /* The workspace can use the choice for this visit. */ }
}

function WorkspaceLinks({ current, activity, dock = false, onNavigate }: {
  current: string;
  activity: string;
  dock?: boolean;
  onNavigate?: () => void;
}) {
  return (
    <nav className={dock ? 'pw-dock' : 'pw-nav'} aria-label={dock ? 'Quick navigation' : 'Workspace'}
      style={dock ? { gridTemplateColumns: `repeat(${NAVIGATION.length}, minmax(0, 1fr))` } : undefined}>
      {NAVIGATION.map(({ path, title, short, icon: Icon }) => (
        <Link key={path} className={dock ? 'pw-dock-link' : 'pw-nav-link'} to={path === '/activity' ? activity : path}
          aria-current={current === path ? 'page' : undefined} onClick={onNavigate} title={title}>
          <Icon aria-hidden /><span className="pw-nav-label">{dock ? short : title}</span>
        </Link>
      ))}
    </nav>
  );
}

function Sidebar({ current, activity, dark, rail = false, drawer = false, desktop, onToggle, onNavigate, onAppearance }: {
  current: string;
  activity: string;
  dark: boolean;
  rail?: boolean;
  drawer?: boolean;
  desktop: boolean;
  onToggle: () => void;
  onNavigate?: () => void;
  onAppearance: () => void;
}) {
  const toggleLabel = drawer ? 'Close navigation' : !desktop ? 'Open navigation' : rail ? 'Expand sidebar' : 'Collapse sidebar';
  const ToggleIcon = drawer ? X : rail ? PanelLeftOpen : PanelLeftClose;
  const appearanceLabel = dark ? 'Switch to light theme' : 'Switch to dark theme';
  const { key } = useLocation();
  return (
    <div className={`pw-sidebar-body${rail ? ' pw-sidebar-body--rail' : ''}`}>
      <div className="pw-sidebar-head">
        <Link to={WORKSPACE_HOME} className="pw-brand" aria-label="Pusaka workspace" onClick={onNavigate}>
          <span className="pw-brand-mark"><Logo size={30} /></span>
          <span className="pw-nav-label">Pusaka</span>
        </Link>
        <button type="button" className="pw-icon" aria-label={toggleLabel} title={toggleLabel} onClick={onToggle}>
          <ToggleIcon aria-hidden />
        </button>
      </div>
      <WalletButton key={key} profile planLink={WORKSPACE_HOME} />
      <div className="pw-sidebar-scroll">
        <WorkspaceLinks current={current} activity={activity} onNavigate={onNavigate} />
        <nav aria-label="Resources" className="pw-nav pw-resources">
          <div className="pw-sidebar-label">Resources</div>
          <Link to="/demo" className="pw-nav-link" aria-current={current === '/demo' ? 'page' : undefined}
            title="Demo" onClick={onNavigate}>
            <FlaskConical aria-hidden /><span className="pw-nav-label">Demo</span>
          </Link>
          <Link to={HELP_PATH} className="pw-nav-link" aria-current={current === HELP_PATH ? 'page' : undefined}
            title="Need help? Plain answers and a glossary" onClick={onNavigate}>
            <LifeBuoy aria-hidden /><span className="pw-nav-label">Need help?</span>
          </Link>
          <DocsLink className="pw-nav-link" title="Technical docs: contracts, events and Reactive loops" onClick={onNavigate}>
            <BookOpen aria-hidden /><span className="pw-nav-label">Technical docs</span>
          </DocsLink>
        </nav>
      </div>
      <div className="pw-sidebar-foot">
        <button type="button" className="pw-nav-link" aria-label={appearanceLabel} title={appearanceLabel} onClick={onAppearance}>
          {dark ? <Sun aria-hidden /> : <Moon aria-hidden />}
          <span className="pw-nav-label">{dark ? 'Light appearance' : 'Dark appearance'}</span>
        </button>
        <Link to="/" className="pw-nav-link" title="Pusaka home" onClick={onNavigate}>
          <ArrowUpRight aria-hidden /><span className="pw-nav-label">Pusaka home</span>
        </Link>
      </div>
    </div>
  );
}

function TestnetBadge() {
  return (
    <Link to={helpPath('test-mode')} className="pw-testnet" title="Test networks: free test money with no real value. Tap to learn more.">
      <i aria-hidden />Testnets
    </Link>
  );
}

export function WorkspaceLayout({ children, latestPlan }: { children: ReactNode; latestPlan?: string | null }) {
  const location = useLocation();
  const matches = useMatches();
  const plan = useMatch('/plan/:id/*')?.params.id;
  const heir = useMatch('/heir/:id/:recipient')?.params.id;
  const title = (matches.at(-1)?.handle as { title: string } | undefined)?.title ?? 'Workspace';
  const activity = activityPath(plan ?? heir);
  const path = location.pathname.replace(/\/$/, '');
  const current = title === 'Activity' ? '/activity'
    : plan && latestPlan?.toLowerCase() === plan.toLowerCase() ? WORKSPACE_HOME : path;
  const desktop = useMedia('(min-width: 1280px)');
  const { dark, toggle } = useTheme();
  const [folded, setFolded] = useState(() => preference(FOLD_KEY) === '1');
  const [drawerKey, setDrawerKey] = useState<string | null>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  const main = useRef<HTMLElement>(null);
  const drawerId = useId();
  const rail = !desktop || folded;
  const open = !desktop && drawerKey === location.key;
  if (drawerKey !== null && !open) setDrawerKey(null);

  useLayoutEffect(() => {
    const dialog = drawer.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    document.title = `${title} · Pusaka`;
  }, [title]);

  function toggleSidebar() {
    if (!desktop) {
      setDrawerKey(location.key);
      return;
    }
    setFolded(!folded);
    remember(FOLD_KEY, folded ? '0' : '1');
  }

  function closeDrawer() { setDrawerKey(null); }

  const sidebarProps = { current, activity, desktop, dark, onAppearance: toggle };
  const skip = (
    <a className="skip-link" href="#workspace-main" onClick={(event) => {
      event.preventDefault();
      main.current?.focus({ preventScroll: true });
      main.current?.scrollIntoView();
    }}>Skip to content</a>
  );

  // An heir opens a shared link and has nothing to manage: no owner navigation and no wallet prompt.
  if (heir) {
    const appearanceLabel = dark ? 'Switch to light theme' : 'Switch to dark theme';
    return (
      <div className="pw-app pw-app--guest">
        {skip}
        <div className="pw-workspace">
          <header className="pw-topbar pw-topbar--guest">
            <Link to="/" className="pw-guest-brand" aria-label="Pusaka home">
              <span className="pw-brand-mark"><Logo size={24} /></span><span>Pusaka</span>
            </Link>
            <TestnetBadge />
            <Link to={HELP_PATH} className="pw-icon" aria-label="Help" title="Help"><LifeBuoy aria-hidden /></Link>
            <button type="button" className="pw-icon" aria-label={appearanceLabel} title={appearanceLabel} onClick={toggle}>
              {dark ? <Sun aria-hidden /> : <Moon aria-hidden />}
            </button>
          </header>
          <main id="workspace-main" tabIndex={-1} ref={main}>{children}</main>
        </div>
        <ScrollRestoration />
      </div>
    );
  }

  return (
    <div className={`pw-app${rail ? ' pw-app--rail' : ''}`}>
      {skip}
      <aside className="pw-sidebar">
        <Sidebar {...sidebarProps} rail={rail} onToggle={toggleSidebar} />
      </aside>
      <div className="pw-workspace">
        <header className="pw-topbar">
          <button type="button" className="pw-icon pw-menu-trigger" aria-label="Open navigation" aria-controls={drawerId}
            aria-expanded={open} onClick={toggleSidebar}>
            <Menu aria-hidden />
          </button>
          <Link to={WORKSPACE_HOME} className="pw-mobile-brand" aria-label="Pusaka workspace"><Logo size={19} /><span>Pusaka</span></Link>
          <nav className="pw-location" aria-label="Breadcrumb">
            <Link to={WORKSPACE_HOME}>Workspace</Link>
            <ChevronRight size={14} aria-hidden />
            <strong aria-current="page">{title}</strong>
          </nav>
          <TestnetBadge />
          <WalletButton key={location.key} planLink={WORKSPACE_HOME} />
        </header>
        <main id="workspace-main" tabIndex={-1} ref={main}>{children}</main>
        <WorkspaceLinks current={current} activity={activity} dock />
      </div>
      <dialog id={drawerId} ref={drawer} className="pw-nav-drawer" aria-label="Workspace navigation"
        onCancel={(event) => { event.preventDefault(); closeDrawer(); }}
        onClick={(event) => { if (event.target === drawer.current) closeDrawer(); }}>
        {open && <Sidebar {...sidebarProps} drawer onToggle={closeDrawer} onNavigate={closeDrawer} />}
      </dialog>
      <ScrollRestoration />
    </div>
  );
}
