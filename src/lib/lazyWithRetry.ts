import React, { ComponentType } from 'react';

export const CHUNK_RELOAD_KEY = 'healix_chunk_reload_ts';
const CHUNK_RELOAD_COOLDOWN_MS = 15_000;

export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false;
  const err = error as { name?: unknown; message?: unknown };
  const name = typeof err.name === 'string' ? err.name : '';
  const message =
    typeof error === 'string'
      ? error
      : typeof err.message === 'string'
        ? err.message
        : '';

  if (name === 'ChunkLoadError') return true;

  const normalized = message.toLowerCase();
  return (
    normalized.includes('failed to fetch dynamically imported module') ||
    normalized.includes('error loading dynamically imported module') ||
    normalized.includes('importing a module script failed') ||
    normalized.includes('loading chunk') ||
    normalized.includes('loading css chunk') ||
    normalized.includes('unable to preload css') ||
    normalized.includes('chunkloaderror') ||
    normalized.includes("cannot read properties of undefined (reading '")
  );
}

const WINDOW_NAME_PREFIX = 'healix_chunk_reload:';

function readLastReloadTs(): number {
  try {
    const raw = window.sessionStorage.getItem(CHUNK_RELOAD_KEY);
    if (raw) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
  } catch {
    // Fallback to window.name when third-party iframe sessionStorage is restricted.
  }

  try {
    if (typeof window.name === 'string' && window.name.startsWith(WINDOW_NAME_PREFIX)) {
      const parsed = Number(window.name.slice(WINDOW_NAME_PREFIX.length));
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
  } catch {
    // Ignore restricted window.name access.
  }
  return 0;
}

function writeLastReloadTs(ts: number | null): void {
  try {
    if (ts === null) {
      window.sessionStorage.removeItem(CHUNK_RELOAD_KEY);
    } else {
      window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(ts));
    }
  } catch {
    // Fallback below
  }

  try {
    if (ts === null) {
      if (typeof window.name === 'string' && window.name.startsWith(WINDOW_NAME_PREFIX)) {
        window.name = '';
      }
    } else {
      window.name = `${WINDOW_NAME_PREFIX}${ts}`;
    }
  } catch {
    // Ignore restricted window.name access.
  }
}

export function clearChunkReloadGuard(): void {
  writeLastReloadTs(null);
}

export function triggerSingleReload(): boolean {
  try {
    const now = Date.now();
    const lastTs = readLastReloadTs();

    if (lastTs > 0 && now - lastTs < CHUNK_RELOAD_COOLDOWN_MS) {
      return false;
    }

    writeLastReloadTs(now);
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return React.lazy(async () => {
    try {
      const mod = await importer();
      if (!mod || !mod.default) {
        throw new Error('ChunkLoadError: Resolved lazy module was empty.');
      }
      return mod;
    } catch (firstError) {
      if (isChunkLoadError(firstError)) {
        // Brief single retry in case the dev server or build output was momentarily cycling.
        await new Promise((resolve) => setTimeout(resolve, 250));
        try {
          const retryMod = await importer();
          if (retryMod && retryMod.default) {
            return retryMod;
          }
        } catch {
          // Proceed to clean single-reload recovery below.
        }

        if (triggerSingleReload()) {
          // Keep the Suspense fallback visible while the browser navigates to fresh assets.
          return new Promise<{ default: T }>(() => {});
        }
      }
      throw firstError;
    }
  });
}

export function lazyNamed<T extends ComponentType<any>>(
  importer: () => Promise<Record<string, any> | undefined>,
  exportName: string
): React.LazyExoticComponent<T> {
  return lazyWithRetry(async () => {
    const mod = await importer();
    const Comp = mod?.[exportName] ?? mod?.default;
    if (!Comp) {
      throw new Error(`ChunkLoadError: Failed to resolve module export "${exportName}"`);
    }
    return { default: Comp as T };
  });
}
