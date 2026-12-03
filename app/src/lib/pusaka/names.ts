/**
 * Heir names live only in this browser. The contracts store addresses and shares, so the create flow saves the
 * names it collected here and the plan screens read them back.
 */
const keyFor = (plan: string, heir: string) => 'pusaka-heir-name:' + plan.toLowerCase() + ':' + heir.toLowerCase();

export function rememberHeirNames(plan: string, heirs: { address: string; name?: string }[]): void {
  for (const { address, name } of heirs) {
    const value = name?.trim();
    if (!value) continue;
    try { localStorage.setItem(keyFor(plan, address), value); }
    catch { /* Storage can be unavailable; names then fall back to addresses. */ }
  }
}

export function heirName(plan: string, heir: string): string | undefined {
  try { return localStorage.getItem(keyFor(plan, heir))?.trim() || undefined; }
  catch { return undefined; }
}
