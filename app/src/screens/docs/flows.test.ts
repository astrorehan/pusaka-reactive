import { describe, expect, it } from 'vitest';
import { recordedLoops } from '../../lib/pusaka/recordedDemo';
import { SECTIONS } from './chapters';
import { LOOP_ORDER } from './evidence';
import { FLOWS, type FlowRoute } from './flows';
import { inlineTokens, plainText } from './inline';

const contractSources = Object.values(import.meta.glob('../../../../contracts/src/*.sol', {
  query: '?raw', import: 'default', eager: true,
}) as Record<string, string>).join('\n');

const sectionIds = new Set(SECTIONS.map((section) => section.id));

/** Every route each loop can show, with the choices that lead to it. */
function routes() {
  return FLOWS.flatMap((flow) => flow.left.choices.flatMap((left) => flow.right.choices.map((right) => ({
    flow, left, right, route: flow.resolve(left.id, right.id),
  }))));
}

function texts(route: FlowRoute) {
  return [route.note, route.from.text, route.to.text, ...route.steps.map((step) => step.text), ...route.tags.map((tag) => tag.text)];
}

describe('Loop Explorer flows', () => {
  it('has one tab per Reactive loop, in the landing order', () => {
    expect(FLOWS.map((flow) => flow.id)).toEqual(LOOP_ORDER);
    for (const flow of FLOWS) {
      expect(flow.left.choices.length).toBeGreaterThanOrEqual(2);
      expect(flow.right.choices.length).toBeGreaterThanOrEqual(2);
      // The first choices are the happy path, shown when a tab opens.
      expect(flow.left.choices[0].warn).toBeUndefined();
      expect(flow.right.choices[0].warn).toBeUndefined();
      expect(flow.resolve(flow.left.choices[0].id, flow.right.choices[0].id).tone).toBe('ok');
    }
  });

  it('resolves every pair of choices to a drawable route', () => {
    for (const { flow, left, right, route } of routes()) {
      const where = `${flow.id}: ${left.id} → ${right.id}`;
      expect([2, 3], where).toContain(route.hops.length);
      expect(route.steps.length, where).toBeGreaterThanOrEqual(2);
      expect(route.tags.length, where).toBe(3);
      expect(sectionIds.has(route.spec), `${where}: #${route.spec}`).toBe(true);
      for (const hop of route.hops) expect(hop.label.length, where).toBeLessThanOrEqual(22);
      // A warning choice shows the orange route. The one exception: the owner stopping a claim is the same safe
      // route however the claim was opened.
      const stopsClaim = flow.id === 'claim' && right.id === 'stopped';
      if (right.warn || (left.warn && !stopsClaim)) expect(route.tone, where).toBe('warn');
      if (route.tone === 'warn') expect(route.tags.some((tag) => tag.tone === 'warn'), where).toBe(true);
    }
  });

  it('only crosses chains through Reactive', () => {
    for (const { flow, left, right, route } of routes()) {
      const chains = route.hops.map((hop) => hop.chain);
      for (let i = 1; i < chains.length; i++) {
        // A callback from Lasna can land anywhere; any other hop stays on its chain or hands over to Lasna.
        if (chains[i - 1] !== 'lasna' && chains[i] !== chains[i - 1]) {
          expect(chains[i], `${flow.id}: ${left.id} → ${right.id}`).toBe('lasna');
        }
      }
    }
  });

  it('writes clean inline Markdown', () => {
    for (const { flow, route } of routes()) {
      for (const text of texts(route)) expect(plainText(text), flow.id).not.toMatch(/\*\*|`/);
    }
  });

  it('names only functions and events the contracts have', () => {
    const names = new Set<string>();
    const add = (text: string) => {
      const call = /^(?:\w+\.)?(\w+)\(/.exec(text);
      if (call) names.add(`function ${call[1]}(`);
    };
    for (const { route } of routes()) {
      route.hops.forEach((hop) => add(hop.label));
      route.tags.forEach((tag) => add(tag.text));
      for (const text of texts(route)) {
        for (const token of inlineTokens(text)) if (token.kind === 'code') add(token.text);
      }
    }
    expect(names.size).toBeGreaterThan(12);
    for (const name of names) {
      if (name === 'function min(') continue; // min(allowance, balance), the rule, not a function
      expect(contractSources.includes(name), name).toBe(true);
    }
    for (const event of ['SatelliteRequested', 'Distributed', 'OwnerActive']) {
      expect(contractSources.includes(`event ${event}(`), event).toBe(true);
    }
  });

  it('links each loop to its recorded transactions', () => {
    for (const flow of FLOWS) {
      const trace = recordedLoops[flow.id];
      for (const hop of [trace.origin, trace.reactive, trace.callback]) expect(hop.hash).toMatch(/^0x[0-9a-f]{64}$/);
    }
  });
});
