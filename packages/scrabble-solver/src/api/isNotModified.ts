import { type NextApiRequest } from 'next';

/**
 * Whether the client already holds the payload with this ETag, so a bodyless 304 answers it.
 * A client asking for `Cache-Control: no-cache` wants the whole payload regardless of what it holds.
 */
export function isNotModified({ headers }: NextApiRequest, etag: string): boolean {
  const ifNoneMatch = headers['if-none-match'];

  if (typeof ifNoneMatch === 'undefined' || hasNoCacheDirective(headers['cache-control'])) {
    return false;
  }

  if (ifNoneMatch.trim() === '*') {
    return true;
  }

  return ifNoneMatch.split(',').some((candidate) => getOpaqueTag(candidate.trim()) === getOpaqueTag(etag));
}

function hasNoCacheDirective(cacheControl: string | undefined): boolean {
  return cacheControl?.split(',').some((directive) => directive.trim().toLowerCase() === 'no-cache') ?? false;
}

/** If-None-Match compares weakly: a proxy that transforms the payload may have weakened the ETag it passed on. */
function getOpaqueTag(etag: string): string {
  return etag.replace(/^W\//, '');
}
