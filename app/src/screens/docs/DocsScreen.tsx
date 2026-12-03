import { useEffect, type ComponentType } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { HomeFooter } from '../home/HomeFooter';
import { ClaimsPage, ContractsPage, CreatePlanPage, PayoutsPage, ProofOfLifePage, SafetyPage, TokensFeesPage } from './GuidePages';
import { OverviewPage } from './OverviewPage';
import '../plan/plan.css';
import './docs.css';

// One page for all the docs. Each topic keeps its old slug as an anchor, so /docs/:page can redirect here.
const PARTS: { id: string; Page: ComponentType }[] = [
  { id: 'overview', Page: OverviewPage },
  { id: 'create-a-plan', Page: CreatePlanPage },
  { id: 'proof-of-life', Page: ProofOfLifePage },
  { id: 'claims-and-review', Page: ClaimsPage },
  { id: 'payouts', Page: PayoutsPage },
  { id: 'deposit-or-pledge', Page: TokensFeesPage },
  { id: 'safety-by-design', Page: SafetyPage },
  { id: 'deployed-contracts', Page: ContractsPage },
];

export function DocsScreen() {
  useEffect(() => { document.title = 'Docs · Pusaka'; }, []);

  return (
    <>
      <div className="docs enter">
        <header className="docs-hero" aria-labelledby="docs-title">
          <p className="docs-kicker">/ Pusaka · the docs</p>
          <h1 className="docs-display" id="docs-title">Set it up once. Reactive does the rest.</h1>
          <div className="docs-hero__bar">
            <p className="docs-lead">
              You sign one transaction on Base. Reactive watches your wallet on Base and Unichain, opens a claim if you go
              quiet, and pays your heirs on both chains. Pick a loop below to see which chain starts it, what Reactive
              does, and what the plan checks.
            </p>
            <Link className="docs-quicklink" to="/demo">New here? Watch the live demo <ArrowRight aria-hidden /></Link>
          </div>
        </header>
        {PARTS.map(({ id, Page }) => (
          <section key={id} id={id} className="dx-body">
            <Page />
          </section>
        ))}
      </div>
      <HomeFooter />
    </>
  );
}
