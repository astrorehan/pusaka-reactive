import { CloudOff, Link2Off, SearchX, WifiOff } from 'lucide-react';
import { Button, ButtonLink } from '../../components/Button';
import { StateMessage } from '../../components/StateMessage';
import type { usePlan } from './usePlan';

const messages = {
  invalid: { icon: Link2Off, title: 'This plan link is incomplete', text: 'Copy the whole link again, or enter the plan’s ID: its contract address on Base Sepolia, 0x followed by 40 letters and numbers.' },
  missing: { icon: SearchX, title: 'We couldn’t find this plan', text: 'This address is missing from the Pusaka registry on Base Sepolia.' },
  'demo-missing': { icon: SearchX, title: 'This demo plan is missing', text: 'Custom demo plans are saved in the browser that created them. You can still open the example plan.' },
  'demo-only': { icon: Link2Off, title: 'Live plans are unavailable here', text: 'This build is in demo mode. Try the guided example to see how Pusaka works.' },
  network: { icon: CloudOff, title: 'Can’t reach Base Sepolia', text: 'The network hasn’t returned the plan. Try loading it again.' },
  offline: { icon: WifiOff, title: 'You’re offline', text: 'Reconnect to the internet to read this plan from Base Sepolia.' },
};

export function PlanMessage({ view }: { view: ReturnType<typeof usePlan> }) {
  if (view.loading) return <PlanSkeleton />;
  const kind = view.issue ?? 'network';
  const { icon: Icon, title, text } = messages[kind];
  return (
    <StateMessage icon={<Icon />} title={title} text={text} actions={<>
      {kind === 'network' || kind === 'offline'
        ? <Button type="button" onClick={view.refresh}>Try again</Button>
        : <ButtonLink to="/plan">Find a plan</ButtonLink>}
      <ButtonLink to="/demo" variant="secondary">Try the demo</ButtonLink>
    </>} />
  );
}

function PlanSkeleton() {
  return (
    <div className="pn" aria-busy="true" aria-label="Loading plan from Base Sepolia">
      <div className="pn-skeleton pn-skeleton--title" />
      <div className="pn-columns">
        <div className="pn-card pn-skeleton-card" aria-hidden>
          <div className="pn-skeleton pn-skeleton--ring" />
          <div className="pn-skeleton" /><div className="pn-skeleton" />
        </div>
        <div className="pn-card pn-skeleton-card" aria-hidden>
          <div className="pn-skeleton" /><div className="pn-skeleton" /><div className="pn-skeleton" /><div className="pn-skeleton" />
        </div>
      </div>
      <p className="sr-only" role="status">Reading Base Sepolia…</p>
    </div>
  );
}
