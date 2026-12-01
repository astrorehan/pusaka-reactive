import { addressFrom } from './chains';
import type { Address } from 'viem';

export function isDemoId(id: string) {
  return id === 'demo' || /^demo-[a-f0-9-]{36}$/.test(id);
}

export function planPath(id: string) {
  return `/plan/${id}`;
}

export function heirPath(id: string, heir: Address) {
  return `/heir/${id}/${heir}`;
}

export function readPlanLink(input: string): string | null {
  const clean = input.trim();
  const standalone = addressFrom(clean);
  if (standalone) return planPath(standalone);
  try {
    const url = new URL(clean, window.location.origin);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    const [, route, id, heir, extra] = url.pathname.replace(/\/$/, '').split('/');
    const plan = addressFrom(id) ?? (id && isDemoId(id) ? id : null);
    if (!plan || extra !== undefined) return null;
    if (route === 'plan' && heir === undefined) return planPath(plan);
    const heirAddress = route === 'heir' ? addressFrom(heir) : null;
    return heirAddress ? heirPath(plan, heirAddress) : null;
  } catch {
    return null;
  }
}
