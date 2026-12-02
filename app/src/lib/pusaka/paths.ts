import { addressFrom } from './chains';
import type { Address } from 'viem';

const BASE_PATH = import.meta.env.BASE_URL.replace(/\/$/, '');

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
  return new URL(`${BASE_PATH}${path}`, window.location.origin).href;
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
    let pathname = url.pathname.replace(/\/$/, '');
    if (BASE_PATH && (pathname === BASE_PATH || pathname.startsWith(`${BASE_PATH}/`))) pathname = pathname.slice(BASE_PATH.length);
    const [, route, id, heir, extra] = pathname.split('/');
    const plan = addressFrom(id) ?? (id && isDemoId(id) ? id : null);
    if (!plan || extra !== undefined) return null;
    if (route === 'plan' && heir === undefined) return planPath(plan);
    const heirAddress = route === 'heir' ? addressFrom(heir) : null;
    return heirAddress ? heirPath(plan, heirAddress) : null;
  } catch {
    return null;
  }
}
