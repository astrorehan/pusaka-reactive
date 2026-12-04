// Pusaka's public domain: the app on www.pusaka.space, the technical docs on docs.pusaka.space. One build serves
// both hosts; the docs host shows the docs at "/" and sends every other path back to the app.
const SITE = 'pusaka.space';

export const APP_ORIGIN = `https://www.${SITE}`;
export const DOCS_ORIGIN = `https://docs.${SITE}`;

/** This page was served from the docs subdomain. */
export const onDocsHost = typeof window !== 'undefined' && window.location.hostname === `docs.${SITE}`;

/** Local development keeps the docs at /docs, so they can be worked on without the subdomain. */
const localDocs = import.meta.env.DEV;

/** Where the docs open: a path inside this app (`internal`), or the docs site. `hash` is a section, e.g. "#payouts". */
export function docsTarget(hash = ''): { internal: true; to: string } | { internal: false; href: string } {
  if (onDocsHost) return { internal: true, to: `/${hash}` };
  if (localDocs) return { internal: true, to: `/docs${hash}` };
  return { internal: false, href: `${DOCS_ORIGIN}/${hash}` };
}

/** Leaves this host for the same path on another origin; a router loader returns its result. */
export function leaveFor(url: string) {
  window.location.replace(url);
  return null;
}
