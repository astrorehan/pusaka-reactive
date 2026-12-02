import { createBrowserRouter } from 'react-router-dom';
import { FirstLoad, RouteError } from './components/RouteStates';
import { NotFoundScreen } from './screens/NotFoundScreen';

export const router = createBrowserRouter([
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
      { path: 'activity', handle: { title: 'Activity' }, lazy: async () => ({ Component: (await import('./screens/workspace/ActivityScreen')).ActivityScreen }) },
      { path: 'plan/:id/activity', handle: { title: 'Activity' }, lazy: async () => ({ Component: (await import('./screens/workspace/ActivityScreen')).ActivityScreen }) },
      { path: 'heir/:id/:recipient', handle: { title: 'Heir share' }, lazy: async () => ({ Component: (await import('./screens/plan/HeirScreen')).HeirScreen }) },
    ],
  },
  {
    lazy: async () => ({ Component: (await import('./components/AppShell')).AppShell }),
    HydrateFallback: FirstLoad,
    ErrorBoundary: RouteError,
    children: [
      { index: true, lazy: async () => ({ Component: (await import('./screens/home/HomeScreen')).HomeScreen }) },
      { path: 'how-it-works', lazy: async () => ({ Component: (await import('./screens/home/HowItWorksScreen')).HowItWorksScreen }) },
      { path: '*', Component: NotFoundScreen },
    ],
  },
], { basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/' });
