import { BASE } from '../asset';
import { addressFrom } from './chains';
import type { Address } from 'viem';

export function isDemoId(id: string) {
  return id === 'demo' || /^demo-[a-f0-9-]{36}$/.test(id);
}

export function planPath(id: string) {
  return `/plan/${id}`;
}

export function readyPath(id: string) {
  return `${planPath(id)}/ready`;
}

export function activityPath(id?: string) {
  return id ? `${planPath(id)}/activity` : '/activity';
}

export function absolutePlanLink(path: string) {
  const relative = import.meta.env.VITE_HASH_ROUTING === '1' ? `#${path}` : path.slice(1);
  return new URL(BASE + relative, window.location.origin).href;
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
    const pathname = url.hash.startsWith('#/') ? url.hash.slice(1).split(/[?#]/, 1)[0] : url.pathname;
    const match = /\/(plan\/[^/]+|heir\/[^/]+\/[^/]+)\/?$/.exec(pathname);
    if (!match) return null;
    const [route, id, heir] = match[1].split('/');
    const plan = addressFrom(id) ?? (id && isDemoId(id) ? id : null);
    if (!plan) return null;
    if (route === 'plan') return planPath(plan);
    const heirAddress = addressFrom(heir);
    return heirAddress ? heirPath(plan, heirAddress) : null;
  } catch {
    return null;
  }
}
