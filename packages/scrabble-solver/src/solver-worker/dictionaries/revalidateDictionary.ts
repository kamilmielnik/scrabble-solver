import { type Locale } from '@scrabble-solver/types';

import { buildDictionary } from './buildDictionary';
import { DICTIONARY_CACHE, VERSION_HEADER } from './constants';
import { expirationManager } from './expirationManager';
import { getDictionaryDownloadUrl } from './getDictionaryDownloadUrl';
import { getDictionaryUrl } from './getDictionaryUrl';
import { readVersion } from './readVersion';
import { clearRevalidatedAt, readRevalidatedAt, writeRevalidatedAt } from './revalidatedAt';

const REVALIDATION_INTERVAL = 60 * 60 * 1000;

const requests: Partial<Record<Locale, Promise<void> | undefined>> = {};
const resetWhileRevalidating = new Set<Locale>();

/**
 * When a downloaded dictionary last could not be built or stored. Every solve revalidates, so retrying
 * each time would keep a device that cannot do it busy for seconds per solve. Kept in memory only, so
 * that a reload retries.
 */
const failedAt: Partial<Record<Locale, number>> = {};

export function revalidateDictionary(locale: Locale): Promise<void> {
  const inFlight = requests[locale];

  if (inFlight) {
    return inFlight;
  }

  // Registered before the first await, so concurrent callers share this request.
  const request = revalidateWhenStale(locale).finally(() => {
    requests[locale] = undefined;
  });

  requests[locale] = request;
  return request;
}

/**
 * Lets the next access revalidate immediately - used when the cached dictionary
 * is deleted, so its replacement is not stuck behind the throttle.
 * A revalidation already in flight when this runs saw the deleted entry, so it
 * must not arm the throttle when it finishes.
 * Both in-memory guards are raised before the first await, so a caller that
 * runs this straight after deleting the entry leaves no gap for a revalidation
 * to slip into.
 */
export async function resetRevalidationThrottle(locale: Locale): Promise<void> {
  resetWhileRevalidating.add(locale);
  await clearRevalidatedAt(locale);
}

async function revalidateWhenStale(locale: Locale): Promise<void> {
  const attemptedAt = Math.max(await readRevalidatedAt(locale), failedAt[locale] ?? 0);

  if (Date.now() - attemptedAt < REVALIDATION_INTERVAL) {
    return;
  }

  resetWhileRevalidating.delete(locale);
  await revalidate(locale);

  if (!resetWhileRevalidating.has(locale)) {
    await writeRevalidatedAt(locale, Date.now());
  }
}

/**
 * `no-cache` revalidates against the server without letting the HTTP cache
 * answer, while still allowing a 304 that keeps the multi-megabyte cached body
 * untouched; only a real 200 builds and rewrites it. `no-store` would look equivalent but
 * makes the browser send `Cache-Control: no-cache`, which Next.js reads as an
 * unconditional request and answers with the whole body every time.
 */
async function revalidate(locale: Locale): Promise<void> {
  await expirationManager.expireEntries();

  const url = getDictionaryUrl(locale);
  const cache = await caches.open(DICTIONARY_CACHE);
  const cached = await cache.match(url);
  const etag = cached?.headers.get('etag');
  const response = await fetch(getDictionaryDownloadUrl(locale), {
    cache: 'no-cache',
    headers: etag ? { 'If-None-Match': etag } : {},
  });

  if (response.status === 304) {
    await expirationManager.updateTimestamp(url);
    return;
  }

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }

  const compact = await response.arrayBuffer();

  try {
    const headers = getVersionHeaders(response);
    const request = new Request(url, { headers: { [VERSION_HEADER]: readVersion(headers) ?? '' } });
    await cache.put(request, new Response(await buildDictionary(compact), { headers }));
  } catch (error) {
    failedAt[locale] = Date.now();
    throw error;
  }

  await expirationManager.updateTimestamp(url);
}

/**
 * The cached body is not the downloaded one, so of its headers only those that tell versions apart still apply.
 */
function getVersionHeaders({ headers }: Response): Headers {
  const versionHeaders = new Headers();

  for (const name of ['date', 'etag']) {
    const value = headers.get(name);

    if (value !== null) {
      versionHeaders.set(name, value);
    }
  }

  return versionHeaders;
}
