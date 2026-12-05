import { describe, expect, it } from 'vitest';
import { fillFamilyExample, initialDraft, resolve } from './model';

describe('real faraid examples', () => {
  it('fills the family shape without inventing addresses or demo timing', () => {
    const draft = initialDraft('faraid', false);
    const filled = fillFamilyExample(draft);
    const heirs = resolve(filled).heirs;

    expect(heirs.length).toBeGreaterThan(0);
    expect(heirs.every(({ address }) => address === '')).toBe(true);
    expect(filled.witnesses).toEqual(['', '', '']);
    expect(filled.wait).toBe('180');
    expect(filled.waitUnit).toBe('days');
    expect(filled.review).toBe('7');
    expect(filled.reviewUnit).toBe('days');
    expect(filled.funding).toBe('');
  });
});
