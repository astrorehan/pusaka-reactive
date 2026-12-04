import { createBrowserRouter, createHashRouter, redirect, type RouteObject } from 'react-router-dom';
import { FirstLoad, RouteError } from './components/RouteStates';
import { BASE } from './lib/asset';
import { legacyDocsLoader } from './screens/docs/legacySlugs';
import { NotFoundScreen } from './screens/NotFoundScreen';

const routes: RouteObject[] = [
  // Old addresses of the docs: the overview page and one page per topic, now anchors on /docs.
  // The loaders always redirect, so the empty component never shows.
  { path: 'how-it-works', loader: () => redirect('/docs'), Component: FirstLoad, HydrateFallback: FirstLoad },
  { path: 'docs/:page', loader: legacyDocsLoader, Component: FirstLoad, HydrateFallback: FirstLoad },
  {
    lazy: async () => ({ Component: (await import('./screens/workspace/WorkspacePlanLayout')).WorkspacePlanLayout }),
    HydrateFallback: FirstLoad,
    ErrorBoundary: RouteError,
    children: [
      { path: 'my-plan', handle: { title: 'My plan' }, lazy: async () => ({ Component: (await import('./screens/workspace/MyPlanScreen')).MyPlanScreen }) },
      { path: 'new', handle: { title: 'Plan setup' }, lazy: async () => ({ Component: (await import('./screens/create/SetupScreen')).SetupScreen }) },
      { path: 'demo', handle: { title: 'Demo' }, lazy: async () => ({ Component: (await import('./screens/demo/DemoStory')).DemoStory }) },
      { path: 'plan', handle: { title: 'Find a plan' }, lazy: async () => ({ Component: (await import('./screens/plan/PlanLookup')).PlanLookup }) },
      { path: 'plan/:id/ready', handle: { title: 'Plan ready' }, lazy: async () => ({ Component: (await import('./screens/create/SuccessScreen')).SuccessScreen }) },
      { path: 'plan/:id', handle: { title: 'Inheritance plan' }, lazy: async () => ({ Component: (await import('./screens/plan/PlanScreen')).PlanScreen }) },
      { path: 'for-me', handle: { title: 'Plans for me' }, lazy: async () => ({ Component: (await import('./screens/forme/ForMeScreen')).ForMeScreen }) },
      { path: 'activity', handle: { title: 'Activity' }, lazy: async () => ({ Component: (await import('./screens/workspace/ActivityScreen')).ActivityScreen }) },
      { path: 'plan/:id/activity', handle: { title: 'Activity' }, lazy: async () => ({ Component: (await import('./screens/workspace/ActivityScreen')).ActivityScreen }) },
      { path: 'heir/:id/:recipient', handle: { title: 'Your inheritance' }, lazy: async () => ({ Component: (await import('./screens/plan/HeirScreen')).HeirScreen }) },
      { path: 'help', handle: { title: 'Help' }, lazy: async () => ({ Component: (await import('./screens/help/HelpScreen')).HelpScreen }) },
    ],
  },
  {
    lazy: async () => ({ Component: (await import('./components/AppShell')).AppShell }),
    HydrateFallback: FirstLoad,
    ErrorBoundary: RouteError,
    children: [
      { index: true, lazy: async () => ({ Component: (await import('./screens/home/HomeScreen')).HomeScreen }) },
      { path: 'docs', lazy: async () => ({ Component: (await import('./screens/docs/DocsScreen')).DocsScreen }) },
      { path: '*', Component: NotFoundScreen },
    ],
  },
];

function createAppRouter() {
  if (import.meta.env.VITE_HASH_ROUTING !== '1') {
    return createBrowserRouter(routes, { basename: BASE.replace(/\/$/, '') || '/' });
  }

  // GitHub Pages serves the app's 404 fallback for links shared before hash routing.
  const { pathname, search, hash } = window.location;
  if (pathname.startsWith(BASE) && pathname.length > BASE.length) {
    const route = pathname.slice(BASE.length);
    window.history.replaceState(window.history.state, '', `${BASE}#/${route}${search}${hash}`);
  }
  return createHashRouter(routes);
}

export const router = createAppRouter();
