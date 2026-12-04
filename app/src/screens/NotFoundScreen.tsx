import { useEffect } from 'react';
import { Compass } from 'lucide-react';
import { ButtonLink } from '../components/Button';
import { StateMessage } from '../components/StateMessage';

export function NotFoundScreen() {
  useEffect(() => { document.title = 'Page not found · Pusaka'; }, []);
  return <StateMessage icon={<Compass />} title="Page not found" text="Looking for an inheritance plan? Open the link you were sent, or use Find a plan with its link or ID (its contract address)."
    actions={<><ButtonLink to="/" size="lg">Back to home</ButtonLink><ButtonLink to="/plan" size="lg" variant="secondary">Find a plan</ButtonLink></>} />;
}
