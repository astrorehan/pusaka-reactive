import { useEffect } from 'react';
import { Compass } from 'lucide-react';
import { ButtonLink } from '../components/Button';
import { StateMessage } from '../components/StateMessage';

export function NotFoundScreen() {
  useEffect(() => { document.title = 'Page not found · Pusaka'; }, []);
  return <StateMessage icon={<Compass />} title="Page not found" text="If you were looking for an inheritance plan, open its saved link or search for its contract address."
    actions={<><ButtonLink to="/" size="lg">Back to home</ButtonLink><ButtonLink to="/plan" size="lg" variant="secondary">Find a plan</ButtonLink></>} />;
}
