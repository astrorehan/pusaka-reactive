import { describe, expect, it } from 'vitest';
import { CHAPTERS, FALLBACKS, SECTIONS, chapterMarkdown, idFromHash, matchSections, sectionFromHash, type Block, type VisualId } from './chapters';
import { PAYOUT_GAP, RECORDED_BEQUEST, RUN_EVENTS, clock, percent, recordedParts } from './evidence';
import { inlineTokens, mapLinks, plainText } from './inline';
import { LEGACY_SLUGS, legacyDocsPath } from './legacySlugs';

const contractSources = Object.values(import.meta.glob('../../../../contracts/src/*.sol', {
  query: '?raw', import: 'default', eager: true,
}) as Record<string, string>).join('\n');

/** Every inline string in the docs, with where it came from. */
function texts(): { where: string; text: string }[] {
  const out: { where: string; text: string }[] = [];
  const add = (where: string, text: string) => out.push({ where, text });
  for (const chapter of CHAPTERS) {
    add(chapter.id, chapter.summary);
    for (const section of chapter.sections) {
      section.blocks.forEach((block: Block, index) => {
        const where = `${section.id}[${index}]`;
        if (block.kind === 'p' || block.kind === 'note') add(where, block.text);
        if (block.kind === 'list' || block.kind === 'steps') block.items.forEach((item) => add(where, item));
        if (block.kind === 'checks') block.items.forEach((item) => add(where, item.text));
        if (block.kind === 'table') [...block.head, ...block.rows.flat()].forEach((cell) => add(where, cell));
        if (block.kind === 'visual') add(where, block.md);
      });
    }
  }
  return out;
}

const PAGE_IDS = new Set(['reader', 'loop-explorer', ...SECTIONS.map((section) => section.id), ...CHAPTERS.map((chapter) => `part-${chapter.id}`)]);

describe('docs content', () => {
  it('gives every section a unique anchor', () => {
    const ids = SECTIONS.map((section) => section.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z]+(-[a-z]+)*$/);
    expect(CHAPTERS.map((chapter) => chapter.num)).toEqual(['01', '02', '03', '04', '05']);
    expect(SECTIONS).toHaveLength(16);
  });

  it('sends every old docs page to a section that exists', () => {
    for (const [slug, anchor] of LEGACY_SLUGS) {
      expect(PAGE_IDS.has(anchor), slug).toBe(true);
      expect(legacyDocsPath(slug)).toBe(`/docs#${anchor}`);
    }
    expect(legacyDocsPath('tokens-and-fees')).toBe('/docs#deposit-or-pledge');
    expect(legacyDocsPath('nope')).toBe('/docs');
    expect(legacyDocsPath('constructor')).toBe('/docs');
  });

  it('reads a section from the location hash', () => {
    expect(sectionFromHash('#payouts')).toBe('payouts');
    expect(sectionFromHash('#loop-explorer')).toBeNull();
    expect(sectionFromHash('')).toBeNull();
    expect(idFromHash('#loop-explorer')).toBe('loop-explorer');
    expect(idFromHash('#%E0%A4%A')).toBe('');
  });

  it('only links to anchors that exist on the page', () => {
    for (const { where, text } of texts()) {
      for (const token of inlineTokens(text)) {
        if (token.kind !== 'link') continue;
        if (token.href.startsWith('#')) expect(PAGE_IDS.has(token.href.slice(1)), `${where}: ${token.href}`).toBe(true);
        else expect(token.href, where).toMatch(/^(\/[a-z0-9/-]*|https:\/\/\S+)$/i);
      }
    }
  });

  it('closes every bold, code and link marker', () => {
    for (const { where, text } of texts()) {
      const plain = plainText(text);
      expect(plain, where).not.toMatch(/\*\*|`|\]\(/);
    }
  });

  it('names only functions, events and constants the contracts have', () => {
    const names = new Set<string>();
    for (const { text } of texts()) {
      for (const token of inlineTokens(text)) {
        if (token.kind !== 'code') continue;
        const call = /^(?:\w+\.)?(\w+)\([\w, ]*\)$/.exec(token.text);
        if (call) names.add(`function ${call[1]}`);
        else if (/^[A-Z][A-Z0-9_]+$/.test(token.text)) names.add(`${token.text} =`);
        else if (/^(Distributed|OwnerActive|SatelliteRequested|Transfer)$/.test(token.text)) names.add(`event ${token.text}`);
      }
    }
    expect(names.size).toBeGreaterThan(15);
    for (const name of names) {
      if (name === 'event Transfer') continue; // the ERC-20 event, watched by topic
      expect(contractSources.includes(name), name).toBe(true);
    }
  });
});

describe('inline markdown', () => {
  it('splits bold, code and links', () => {
    expect(inlineTokens('Call **Check in** or `heartbeat()`, see [Activity](/activity) or [`0x12…34`](https://x.test/a).')).toEqual([
      { kind: 'text', text: 'Call ' },
      { kind: 'strong', text: 'Check in' },
      { kind: 'text', text: ' or ' },
      { kind: 'code', text: 'heartbeat()' },
      { kind: 'text', text: ', see ' },
      { kind: 'link', text: 'Activity', href: '/activity', code: false },
      { kind: 'text', text: ' or ' },
      { kind: 'link', text: '0x12…34', href: 'https://x.test/a', code: true },
      { kind: 'text', text: '.' },
    ]);
  });

  it('rewrites link targets only', () => {
    expect(mapLinks('See [here](#payouts) and `a(b)`.', (href) => `https://app.test/docs${href}`))
      .toBe('See [here](https://app.test/docs#payouts) and `a(b)`.');
  });
});

describe('Copy Markdown', () => {
  it('writes a part as headings, lists, tables and code', () => {
    const md = chapterMarkdown(CHAPTERS[0]);
    expect(md.startsWith('# 01 · Guide: Using Pusaka, start to finish\n\n')).toBe(true);
    expect(md).toContain('\n## Create a plan\n');
    expect(md).toContain('\n1. **Heirs and shares.**');
    expect(md).toContain('\n- ✓ An outgoing WETH or USDC transfer');
    expect(md).toContain('\n- ✗ Incoming transfers.');
    expect(md).toContain('\n> After you sign,');

    const evidence = chapterMarkdown(CHAPTERS[4]);
    expect(evidence).toContain('| --- | --- | --- |');
    expect(evidence).toContain('```sh\ngit submodule update --init\ncd contracts\nforge build\nforge test\n```');
  });

  it('can make in-app links absolute', () => {
    const md = chapterMarkdown(CHAPTERS[0], (href) => (href.startsWith('http') ? href : `https://pusaka.test${href.startsWith('#') ? '/docs' : ''}${href}`));
    expect(md).toContain('[Plans for me](https://pusaka.test/for-me)');
    expect(md).toContain('(https://pusaka.test/docs#proof-of-life)');
  });
});

describe('search', () => {
  it('shows everything for an empty query', () => {
    expect(matchSections('')).toBeNull();
    expect(matchSections('   ')).toBeNull();
  });

  it('finds sections by any word in them', () => {
    expect(matchSections('retrySatellite')).toEqual(new Set(['fallbacks']));
    expect(matchSections('faraid')?.has('create-a-plan')).toBe(true);
    expect(matchSections('heartbeat')?.has('proof-of-life')).toBe(true);
    expect(matchSections('USDC')?.has('deposit-or-pledge')).toBe(true);
    expect(matchSections('forge test')).toEqual(new Set(['run-locally']));
  });

  it('needs every word and reports no match', () => {
    expect(matchSections('heartbeat faraid')?.size).toBe(0);
    expect(matchSections('qwertyuiop')?.size).toBe(0);
  });

  it('opens a whole part when only its heading matches', () => {
    expect(matchSections('three chains')).toEqual(new Set(['plan-lifecycle', 'five-loops', 'one-split-two-chains']));
    expect(matchSections('reactive nudges')).toEqual(new Set(['safety-by-design', 'fallbacks', 'limits']));
    // A section that matches on its own wins over the rest of its part.
    expect(matchSections('built')).toEqual(new Set(['plan-lifecycle']));
  });
});

describe('recorded run', () => {
  it('places the five loops on one timeline', () => {
    expect(RUN_EVENTS.map((event) => event.at)).toEqual([0, 24, 275, 487, 490]);
    expect(PAYOUT_GAP).toBe(3);
  });
});

describe('drawings', () => {
  const visual = (id: VisualId) => {
    const found = SECTIONS.flatMap((section) => section.blocks.map((block) => ({ section: section.id, block })))
      .filter(({ block }) => block.kind === 'visual' && block.visual === id);
    expect(found, id).toHaveLength(1);
    const [{ section, block }] = found;
    return { section, md: block.kind === 'visual' ? block.md : '' };
  };

  it('places each drawing once, in the section it explains', () => {
    expect(visual('setup-steps').section).toBe('create-a-plan');
    expect(visual('split').section).toBe('create-a-plan');
    expect(visual('heartbeat-clock').section).toBe('proof-of-life');
    expect(visual('claim-states').section).toBe('claims-and-review');
    expect(visual('cron-cadence').section).toBe('claims-and-review');
    expect(visual('payout-fanout').section).toBe('payouts');
    expect(visual('deposit-pledge').section).toBe('deposit-or-pledge');
    expect(visual('fallbacks').section).toBe('fallbacks');
    expect(visual('contracts').section).toBe('deployed-contracts');
    expect(visual('recorded-run').section).toBe('recorded-run');
  });

  it('splits the whole estate, the bequest first', () => {
    const parts = recordedParts();
    expect(parts[0]).toMatchObject({ label: 'Bequest', share: RECORDED_BEQUEST });
    expect(parts.reduce((sum, part) => sum + part.share, 0)).toBeCloseTo(1, 12);
    expect(parts.map((part) => percent(part.share))).toEqual(['10%', '11.25%', '15%', '42.5%', '21.25%']);
    expect(visual('split').md).toContain('a 10% bequest is paid first. Then faraid splits the rest: wife 11.25%, mother 15%, son 42.5% and daughter 21.25% of the estate.');
  });

  it('keeps the Markdown of every drawing in step with its data', () => {
    expect(visual('fallbacks').md.split('\n')).toHaveLength(FALLBACKS.length + 2);
    expect(visual('fallbacks').md).toContain('| `retrySatellite(plan)` on Lasna |');
    expect(visual('payout-fanout').md).toContain(`${PAYOUT_GAP} seconds later`);
    expect(visual('payout-fanout').md.match(/\]\(https:/g)).toHaveLength(2);
    expect(visual('cron-cadence').md).toContain('| Within the last 20 minutes | `Cron100` | 2 minutes |');
    const run = visual('recorded-run').md.split('\n');
    expect(run).toHaveLength(RUN_EVENTS.length);
    run.forEach((line, index) => expect(line.startsWith(`- **${clock(RUN_EVENTS[index].at)}** ${RUN_EVENTS[index].label}: [`), line).toBe(true));
    expect(run.every((line) => /\]\(https:\/\/\S+\)$/.test(line))).toBe(true);
    expect(clock(0)).toBe('0:00');
    expect(clock(490)).toBe('8:10');
  });
});

