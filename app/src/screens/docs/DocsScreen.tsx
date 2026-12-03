import { useEffect, useRef, type ComponentType } from 'react';
import { Link, NavLink, Navigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { ClaimsPage, ContractsPage, CreatePlanPage, PayoutsPage, ProofOfLifePage, SafetyPage, TokensFeesPage } from './GuidePages';
import { OverviewPage } from './OverviewPage';
import '../plan/plan.css';
import './docs.css';

interface DocPage { slug: string; title: string; group: 'Guide' | 'Reference'; Page: ComponentType }

const PAGES: DocPage[] = [
  { slug: '', title: 'How Pusaka works', group: 'Guide', Page: OverviewPage },
  { slug: 'create-a-plan', title: 'Create a plan', group: 'Guide', Page: CreatePlanPage },
  { slug: 'proof-of-life', title: 'Proof of life', group: 'Guide', Page: ProofOfLifePage },
  { slug: 'claims-and-review', title: 'Claims and review', group: 'Guide', Page: ClaimsPage },
  { slug: 'payouts', title: 'Payouts', group: 'Guide', Page: PayoutsPage },
  { slug: 'tokens-and-fees', title: 'Tokens and fees', group: 'Guide', Page: TokensFeesPage },
  { slug: 'safety', title: 'Safety and fallbacks', group: 'Reference', Page: SafetyPage },
  { slug: 'contracts', title: 'Contracts and evidence', group: 'Reference', Page: ContractsPage },
];

const GROUPS = ['Guide', 'Reference'] as const;
const pathOf = (slug: string) => (slug ? `/docs/${slug}` : '/docs');

export function DocsScreen() {
  const { page: slug = '' } = useParams();
  const index = PAGES.findIndex((page) => page.slug === slug);
  const nav = useRef<HTMLElement>(null);

  useEffect(() => {
    // On narrow screens the sections are a scrolling row of chips; keep the open one in view.
    const row = nav.current;
    if (!row || row.scrollWidth <= row.clientWidth) return;
    row.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [slug]);

  useEffect(() => {
    if (index < 0) return;
    // Runs after the workspace layout sets its own title, so the tab names the page.
    const id = requestAnimationFrame(() => { document.title = `${PAGES[index].title} · Pusaka docs`; });
    return () => cancelAnimationFrame(id);
  }, [index]);

  if (index < 0) return <Navigate to="/docs" replace />;
  const { Page, group } = PAGES[index];
  const previous = PAGES[index - 1];
  const next = PAGES[index + 1];

  return (
    <div className="dx enter">
      <nav className="dx-nav" aria-label="Docs" ref={nav}>
        {GROUPS.map((name) => (
          <div key={name} className="dx-nav-group">
            <p className="dx-nav-label">{name}</p>
            <ul>
              {PAGES.filter((page) => page.group === name).map((page) => (
                <li key={page.slug}>
                  <NavLink to={pathOf(page.slug)} end className="dx-nav-link">{page.title}</NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <article className="dx-body" key={slug}>
        <p className="dx-kicker">{group}</p>
        <Page />
        <nav className="dx-pager" aria-label="More docs">
          {previous
            ? <Link to={pathOf(previous.slug)} className="dx-pager-link"><span><ArrowLeft aria-hidden /> Previous</span><strong>{previous.title}</strong></Link>
            : <span />}
          {next && <Link to={pathOf(next.slug)} className="dx-pager-link dx-pager-link--next"><span>Next <ArrowRight aria-hidden /></span><strong>{next.title}</strong></Link>}
        </nav>
      </article>
    </div>
  );
}
