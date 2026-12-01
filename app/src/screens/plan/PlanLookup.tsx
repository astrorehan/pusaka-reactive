import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Link2 } from 'lucide-react';
import { ButtonLink } from '../../components/Button';
import { StateMessage } from '../../components/StateMessage';
import { PlanLinkForm } from '../home/OpenLinkDialog';

export function PlanLookup() {
  const navigate = useNavigate();
  useEffect(() => { document.title = 'Find a plan · Pusaka'; }, []);
  return (
    <StateMessage icon={<Link2 />} title="Find a plan" text="Use a shared heir link or the plan’s address on Base Sepolia."
      actions={<ButtonLink to="/plan/demo" variant="secondary">Open the demo</ButtonLink>}>
      <PlanLinkForm onOpen={(path) => { void navigate(path); }} />
    </StateMessage>
  );
}
