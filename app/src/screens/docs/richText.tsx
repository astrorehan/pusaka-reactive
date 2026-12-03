import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { inlineTokens, linkKind } from './inline';

/** A link from the docs text: an anchor on this page, a route in the app, or another site in a new tab. */
export function DocLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  const kind = linkKind(href);
  if (kind === 'hash') return <Link className={className} to={{ hash: href }}>{children}</Link>;
  if (kind === 'route') {
    const [pathname, hash] = href.split('#');
    return <Link className={className} to={{ pathname, hash: hash ? `#${hash}` : '' }}>{children}</Link>;
  }
  return (
    <a className={`dx-ext${className ? ` ${className}` : ''}`} href={href} target="_blank" rel="noreferrer">
      {children}<ArrowUpRight aria-hidden />
    </a>
  );
}

/** Renders one string of the docs' small Markdown subset (see inline.ts). */
export function RichText({ text }: { text: string }) {
  return (
    <>
      {inlineTokens(text).map((token, index) => {
        switch (token.kind) {
          case 'text': return <Fragment key={index}>{token.text}</Fragment>;
          case 'strong': return <strong key={index}>{token.text}</strong>;
          case 'code': return <code key={index}>{token.text}</code>;
          case 'link':
            return <DocLink key={index} href={token.href}>{token.code ? <code>{token.text}</code> : token.text}</DocLink>;
        }
      })}
    </>
  );
}
