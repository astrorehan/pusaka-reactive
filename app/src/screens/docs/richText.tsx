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

/**
 * Code such as `PusakaPlan.triggerByInactivity()` may wrap after a dot, never inside a name. A shortened address
 * such as `0x4200…0006` stays whole: a line could otherwise break after its ellipsis.
 */
function Code({ text }: { text: string }) {
  if (text.includes('…')) return <code className="dx-whole">{text}</code>;
  const parts = text.split('.');
  return <code>{parts.map((part, index) => <Fragment key={index}>{index > 0 && <>.<wbr /></>}{part}</Fragment>)}</code>;
}

/** Renders one string of the docs' small Markdown subset (see inline.ts). */
export function RichText({ text }: { text: string }) {
  return (
    <>
      {inlineTokens(text).map((token, index) => {
        switch (token.kind) {
          case 'text': return <Fragment key={index}>{token.text}</Fragment>;
          case 'strong': return <strong key={index}>{token.text}</strong>;
          case 'code': return <Code key={index} text={token.text} />;
          case 'link':
            return <DocLink key={index} href={token.href}>{token.code ? <Code text={token.text} /> : token.text}</DocLink>;
        }
      })}
    </>
  );
}
