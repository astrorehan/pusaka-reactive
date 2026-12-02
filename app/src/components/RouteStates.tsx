import { isRouteErrorResponse, useRouteError } from 'react-router-dom';
import { CircleAlert } from 'lucide-react';
import { ButtonLink } from './Button';
import { StateMessage } from './StateMessage';
import { NotFoundScreen } from '../screens/NotFoundScreen';

export function FirstLoad() { return null; }

export function RouteError() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundScreen />;
  return <StateMessage icon={<CircleAlert />} title="This page couldn’t load" text="Reload Pusaka and try again."
    actions={<ButtonLink href={import.meta.env.BASE_URL}>Back to Pusaka</ButtonLink>} />;
}
