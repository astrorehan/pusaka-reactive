/** The old docs had one page per topic at /docs/:page. Each now lives at an anchor on the one docs page. */
export const LEGACY_SLUGS = new Map<string, string>([
  ['create-a-plan', 'create-a-plan'],
  ['proof-of-life', 'proof-of-life'],
  ['claims-and-review', 'claims-and-review'],
  ['payouts', 'payouts'],
  ['tokens-and-fees', 'deposit-or-pledge'],
  ['safety', 'safety-by-design'],
  ['contracts', 'deployed-contracts'],
]);

/** The docs section an old topic page maps to, as "#anchor", or "" for the top of the docs. */
export function legacyDocsHash(slug: string | undefined) {
  const anchor = slug === undefined ? undefined : LEGACY_SLUGS.get(slug);
  return anchor ? `#${anchor}` : '';
}

export function legacyDocsPath(slug: string | undefined) {
  return `/docs${legacyDocsHash(slug)}`;
}
