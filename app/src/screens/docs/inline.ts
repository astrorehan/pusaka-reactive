// The docs text is written in a small subset of Markdown: **bold**, `code` and [text](href). A link whose whole
// text is code, [`0x12…`](https://…), renders as linked code. Nothing nests further, so the same strings work as
// Copy Markdown output, as search text and as React content, and all three can be tested without a DOM.

export type InlineToken =
  | { kind: 'text'; text: string }
  | { kind: 'strong'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'link'; text: string; href: string; code: boolean };

const PATTERN = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;

export function inlineTokens(source: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  let last = 0;
  for (const match of source.matchAll(PATTERN)) {
    const at = match.index ?? 0;
    if (at > last) tokens.push({ kind: 'text', text: source.slice(last, at) });
    const [, strong, code, label, href] = match;
    if (strong !== undefined) tokens.push({ kind: 'strong', text: strong });
    else if (code !== undefined) tokens.push({ kind: 'code', text: code });
    else {
      const linkedCode = /^`[^`]+`$/.test(label);
      tokens.push({ kind: 'link', text: linkedCode ? label.slice(1, -1) : label, href, code: linkedCode });
    }
    last = at + match[0].length;
  }
  if (last < source.length) tokens.push({ kind: 'text', text: source.slice(last) });
  return tokens;
}

/** The words a reader sees, for search. */
export function plainText(source: string) {
  return inlineTokens(source).map((token) => token.text).join('');
}

/** Rewrites every link target, e.g. to make in-app paths absolute for copied Markdown. */
export function mapLinks(source: string, resolve: (href: string) => string) {
  return source.replace(PATTERN, (whole, _strong, _code, label: string | undefined, href: string | undefined) =>
    label !== undefined && href !== undefined ? `[${label}](${resolve(href)})` : whole);
}

export type LinkKind = 'hash' | 'route' | 'external';

export function linkKind(href: string): LinkKind {
  if (href.startsWith('#')) return 'hash';
  return href.startsWith('/') ? 'route' : 'external';
}
