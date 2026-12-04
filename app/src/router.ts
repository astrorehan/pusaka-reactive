import { createBrowserRouter, createHashRouter, redirect, type RouteObject } from 'react-router-dom';
import { FirstLoad, RouteError } from './components/RouteStates';
import { BASE } from './lib/asset';
import { ToApp } from './components/ToApp';
import { docsTarget, leaveFor, onDocsHost } from './lib/site';
import { legacyDocsHash } from './screens/docs/legacySlugs';
import { NotFoundScreen } from './screens/NotFoundScreen';

const hashRouting = import.meta.env.VITE_HASH_ROUTING === '1';

const docsScreen = async () => ({ Component: (await import('./screens/docs/DocsScreen')).DocsScreen });

/** Opens the docs from the app: /docs itself in local development, docs.pusaka.space everywhere else. */
function docsLoader(slug?: string) {
  const section = slug === undefined ? (hashRouting ? '' : window.location.hash) : legacyDocsHash(slug);
  const target = docsTarget(section);
  return target.internal ? redirect(target.to) : leaveFor(target.href);
}

const appRoutes: RouteObject[] = [
  // Old addresses of the docs: the overview page and one page per topic, now anchors on the one docs page.
  // The loaders always redirect, so the empty component never shows.
  { path: 'how-it-works', loader: () => docsLoader(''), Component: FirstLoad, HydrateFallback: FirstLoad },
  { path: 'docs/:page', loader: ({ params }) => docsLoader(params.page ?? ''), Component: FirstLoad, HydrateFallback: FirstLoad },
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
      import.meta.env.DEV ? { path: 'docs', lazy: docsScreen }
        : { path: 'docs', loader: () => docsLoader(), Component: FirstLoad, HydrateFallback: FirstLoad },
      { path: '*', Component: NotFoundScreen },
    ],
  },
];

/** docs.pusaka.space: the docs at "/"; any other path is a link into the app, so it opens the same path on pusaka.space. */
const docsHostRoutes: RouteObject[] = [
  { path: 'docs', loader: () => redirect('/'), Component: FirstLoad, HydrateFallback: FirstLoad },
  { path: 'docs/:page', loader: ({ params }) => redirect('/' + legacyDocsHash(params.page ?? '')), Component: FirstLoad, HydrateFallback: FirstLoad },
  {
    lazy: async () => ({ Component: (await import('./components/AppShell')).AppShell }),
    HydrateFallback: FirstLoad,
    ErrorBoundary: RouteError,
    children: [
      { index: true, lazy: docsScreen },
      { path: '*', Component: ToApp },
    ],
  },
];

function createAppRouter() {
  const routes = onDocsHost ? docsHostRoutes : appRoutes;
  if (!hashRouting) {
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
