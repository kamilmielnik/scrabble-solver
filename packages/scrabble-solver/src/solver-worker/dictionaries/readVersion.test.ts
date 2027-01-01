import { describe, expect, it } from 'bun:test';

import { readVersion } from './readVersion';

const DATE = 'Thu, 06 Aug 2026 00:00:00 GMT';

describe('readVersion', () => {
  it('reads the ETag, whatever the date is', () => {
    expect(readVersion(new Headers({ date: DATE, etag: '"v1"' }))).toBe('"v1"');
  });

  it('falls back to the date and the length', () => {
    const version = readVersion(new Headers({ 'content-length': '7', date: DATE }));

    expect(version).toBeDefined();
    expect(version).not.toBe(readVersion(new Headers({ 'content-length': '8', date: DATE })));
  });

  it('is undefined without any of them', () => {
    expect(readVersion(new Headers())).toBeUndefined();
  });
});
