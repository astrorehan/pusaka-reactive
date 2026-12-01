import { createBrowserRouter } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { FirstLoad, NotFound, RouteError } from './components/RouteStates';

export const router = createBrowserRouter([
  {
    Component: AppShell,
    HydrateFallback: FirstLoad,
    ErrorBoundary: RouteError,
    children: [
      { index: true, lazy: async () => ({ Component: (await import('./screens/home/HomeScreen')).HomeScreen }) },
      { path: 'how-it-works', lazy: async () => ({ Component: (await import('./screens/home/HowItWorksScreen')).HowItWorksScreen }) },
      { path: 'new', lazy: async () => ({ Component: (await import('./screens/create/CreateScreen')).CreateScreen }) },
      { path: 'plan', lazy: async () => ({ Component: (await import('./screens/plan/PlanLookup')).PlanLookup }) },
      { path: 'plan/:id', lazy: async () => ({ Component: (await import('./screens/plan/PlanScreen')).PlanScreen }) },
      { path: 'heir/:id/:recipient', lazy: async () => ({ Component: (await import('./screens/plan/HeirScreen')).HeirScreen }) },
      { path: '*', Component: NotFound },
    ],
  },
]);
