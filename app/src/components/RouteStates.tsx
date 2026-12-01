import { isRouteErrorResponse, useRouteError } from 'react-router-dom';
import { CircleAlert, MapPinOff } from 'lucide-react';
import { ButtonLink } from './Button';
import { StateMessage } from './StateMessage';

export function FirstLoad() { return null; }

export function NotFound() {
  return <StateMessage icon={<MapPinOff />} title="Page not found" text="You can find a plan by its link or contract address."
    actions={<ButtonLink to="/plan">Find a plan</ButtonLink>} />;
}

export function RouteError() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFound />;
  return <StateMessage icon={<CircleAlert />} title="This page couldn’t load" text="Reload Pusaka and try again."
    actions={<ButtonLink href="/">Back to Pusaka</ButtonLink>} />;
}
