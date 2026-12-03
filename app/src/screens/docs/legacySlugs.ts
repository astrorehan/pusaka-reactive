import { redirect, type LoaderFunctionArgs } from 'react-router-dom';

/** The old docs had one page per topic at /docs/:page. Each now lives at an anchor on the one /docs page. */
export const LEGACY_SLUGS = new Map<string, string>([
  ['create-a-plan', 'create-a-plan'],
  ['proof-of-life', 'proof-of-life'],
  ['claims-and-review', 'claims-and-review'],
  ['payouts', 'payouts'],
  ['tokens-and-fees', 'deposit-or-pledge'],
  ['safety', 'safety-by-design'],
  ['contracts', 'deployed-contracts'],
]);

export function legacyDocsPath(slug: string | undefined) {
  const anchor = slug === undefined ? undefined : LEGACY_SLUGS.get(slug);
  return anchor ? `/docs#${anchor}` : '/docs';
}

export function legacyDocsLoader({ params }: LoaderFunctionArgs) {
  return redirect(legacyDocsPath(params.page));
}
