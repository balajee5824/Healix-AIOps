/**
 * Per-user persisted UI density & panel preference helpers (Part C #11, #12, #13).
 */

function getUserScope(userEmail?: string | null): string {
  return (userEmail || 'anonymous').toLowerCase().replace(/[^a-z0-9]/g, '_');
}

export function loadBoolPref(key: string, userEmail: string | null | undefined, defaultValue: boolean): boolean {
  if (typeof window === 'undefined') return defaultValue;
  try {
    const raw = window.localStorage.getItem(`healix_pref_${key}_${getUserScope(userEmail)}`);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
  } catch {
    // ignore
  }
  return defaultValue;
}

export function saveBoolPref(key: string, userEmail: string | null | undefined, value: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`healix_pref_${key}_${getUserScope(userEmail)}`, value ? 'true' : 'false');
  } catch {
    // ignore
  }
}

export type CardDensityMode = 'condensed' | 'expanded';

export function loadCardDensityPref(pageKey: string, userEmail: string | null | undefined, fallback: CardDensityMode = 'condensed'): CardDensityMode {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(`healix_density_${pageKey}_${getUserScope(userEmail)}`);
    if (raw === 'condensed' || raw === 'expanded') return raw;
  } catch {
    // ignore
  }
  return fallback;
}

export function saveCardDensityPref(pageKey: string, userEmail: string | null | undefined, mode: CardDensityMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`healix_density_${pageKey}_${getUserScope(userEmail)}`, mode);
  } catch {
    // ignore
  }
}
