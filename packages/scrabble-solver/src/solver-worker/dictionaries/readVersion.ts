/** Tells versions of a dictionary apart. Undefined when the headers do not. */
export function readVersion(headers: Headers): string | undefined {
  const etag = headers.get('etag');

  if (etag !== null) {
    return etag;
  }

  const parts = ['date', 'content-length'].map((name) => headers.get(name) ?? '');
  return parts.every((part) => part === '') ? undefined : parts.join('|');
}
