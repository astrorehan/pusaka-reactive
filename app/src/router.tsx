import { createBrowserRouter, isRouteErrorResponse, useRouteError } from 'react-router-dom';
import { CircleAlert, MapPinOff } from 'lucide-react';
import { AppShell } from './components/AppShell';
import { ButtonLink } from './components/Button';
import { StateMessage } from './components/StateMessage';

function FirstLoad() { return null; }

function NotFound() {
  return <StateMessage icon={<MapPinOff />} title="Page not found" text="You can find a plan by its link or contract address."
    actions={<ButtonLink to="/plan">Find a plan</ButtonLink>} />;
}

function RouteError() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFound />;
  return <StateMessage icon={<CircleAlert />} title="This page couldn’t load" text="Reload Pusaka and try again."
    actions={<ButtonLink href="/">Back to Pusaka</ButtonLink>} />;
}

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
