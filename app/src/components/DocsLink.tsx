import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { docsTarget, onDocsHost } from '../lib/site';

/**
 * A link to the docs, wherever they live: docs.pusaka.space in production, /docs in local development. `nav` makes it
 * a navigation item that shows as current while the docs are open.
 */
export function DocsLink({ hash, nav = false, className, title, onClick, children }: {
  hash?: string; nav?: boolean; className?: string; title?: string; onClick?: () => void; children: ReactNode;
}) {
  const target = docsTarget(hash);
  if (!target.internal) return <a href={target.href} className={className} title={title} onClick={onClick}>{children}</a>;
  if (nav) return <NavLink to={target.to} end={onDocsHost} className={className} title={title} onClick={onClick}>{children}</NavLink>;
  return <Link to={target.to} className={className} title={title} onClick={onClick}>{children}</Link>;
}
