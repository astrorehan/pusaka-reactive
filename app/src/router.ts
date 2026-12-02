import { createBrowserRouter } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { FirstLoad, RouteError } from './components/RouteStates';
import { NotFoundScreen } from './screens/NotFoundScreen';

export const router = createBrowserRouter([
  {
    Component: AppShell,
    HydrateFallback: FirstLoad,
    ErrorBoundary: RouteError,
    children: [
      { index: true, lazy: async () => ({ Component: (await import('./screens/home/HomeScreen')).HomeScreen }) },
      { path: 'how-it-works', lazy: async () => ({ Component: (await import('./screens/home/HowItWorksScreen')).HowItWorksScreen }) },
      { path: 'new', lazy: async () => ({ Component: (await import('./screens/create/CreateScreen')).CreateScreen }) },
      { path: 'demo', lazy: async () => ({ Component: (await import('./screens/demo/DemoStory')).DemoStory }) },
      { path: 'plan', lazy: async () => ({ Component: (await import('./screens/plan/PlanLookup')).PlanLookup }) },
      { path: 'plan/:id/ready', lazy: async () => ({ Component: (await import('./screens/create/SuccessScreen')).SuccessScreen }) },
      { path: 'plan/:id', lazy: async () => ({ Component: (await import('./screens/plan/PlanScreen')).PlanScreen }) },
      { path: 'heir/:id/:recipient', lazy: async () => ({ Component: (await import('./screens/plan/HeirScreen')).HeirScreen }) },
      { path: '*', Component: NotFoundScreen },
    ],
  },
], { basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/' });
