/* eslint-disable @typescript-eslint/no-unsafe-call, max-lines */

import { Gaddag } from '@kamilmielnik/gaddag';
import { Locale } from '@scrabble-solver/types';
import { beforeEach, describe, expect, it, mock, spyOn } from 'bun:test';
import { gunzipSync } from 'node:zlib';

import type * as dictionaryLocaleModule from '../../pages/api/dictionary/[locale]/index';
import type * as testApiModule from '../../test/api';

const logEvent = mock<(event: Record<string, unknown>) => void>();
const logError = mock<(operation: string, error: unknown, context: Record<string, unknown>) => void>();
const get = mock((_locale: Locale): Promise<Gaddag> => Promise.resolve(Gaddag.fromArray(['cat'])));

await mock.module('@scrabble-solver/logger', () => ({ logError, logEvent }));
await mock.module('@scrabble-solver/dictionaries', () => ({ dictionaries: { get } }));

const { config, default: handler }: typeof dictionaryLocaleModule =
  await import('../../pages/api/dictionary/[locale]/index');
const { createApiRequest, createApiResponse }: typeof testApiModule = await import('../../test/api');

beforeEach(() => {
  logEvent.mockClear();
  logError.mockClear();
  get.mockClear();
  get.mockImplementation(() => Promise.resolve(Gaddag.fromArray(['cat'])));
});

describe('/api/dictionary/[locale]', () => {
  it('rejects an unknown locale with 400', async () => {
    const response = await download({ locale: 'xx-XX' });

    expect(response.statusCode).toBe(400);
    expect(response.body).toEqual({ error: 'Bad request', message: 'Invalid "locale" parameter' });
  });

  it('serves the dictionary as a binary payload clients revalidate', async () => {
    const response = await download();

    expect(response.statusCode).toBe(200);
    expect(response.headers).toMatchObject({
      'Cache-Control': 'no-cache',
      'Content-Length': (response.body as Buffer).byteLength,
      'Content-Type': 'application/octet-stream',
      ETag: expect.stringMatching(/^"[^"]+"$/) as string,
      Vary: 'Accept-Encoding',
    });
    expect(Gaddag.deserialize(new Uint8Array(response.body as Buffer)).has('cat')).toBe(true);
  });

  it('rejects an unknown format with 400', async () => {
    const response = await download({ format: 'tiny' });

    expect(response.statusCode).toBe(400);
    expect(response.body).toEqual({ error: 'Bad request', message: 'Invalid "format" parameter' });
  });

  it('allows a 50 MB response', () => {
    expect(config.api.responseLimit).toBe('50mb');
  });

  it('logs the download', async () => {
    const response = await download();

    expect(logEvent.mock.calls[0][0]).toMatchObject({
      bytes: (response.body as Buffer).byteLength,
      encoding: 'identity',
      ip: '10.0.0.1',
      locale: Locale.EN_US,
      status: 200,
      type: 'download',
    });
  });

  it('does not send through Next, which would stringify the whole payload for an ETag of its own', async () => {
    const response = createApiResponse();
    const send = spyOn(response, 'send');

    await handler(createApiRequest({ method: 'GET', query: { locale: Locale.EN_US } }), response);

    expect(response.body).toBeInstanceOf(Buffer);
    expect(send).not.toHaveBeenCalled();
  });

  describe('revalidation', () => {
    it.each([['gzip'], ['identity']])(
      'answers 304 without a body to a client holding the %s',
      async (acceptEncoding) => {
        const etag = await getEtag(acceptEncoding);

        const response = await download({ acceptEncoding, ifNoneMatch: etag });

        expect(response.statusCode).toBe(304);
        expect(response.body).toBeUndefined();
        expect(response.headers).toEqual({ 'Cache-Control': 'no-cache', ETag: etag, Vary: 'Accept-Encoding' });
      },
    );

    it('logs no bytes for a 304', async () => {
      const etag = await getEtag();
      logEvent.mockClear();

      await download({ ifNoneMatch: etag });

      expect(logEvent.mock.calls[0][0]).toMatchObject({ bytes: 0, encoding: 'identity', status: 304 });
    });

    it.each<[string, (etag: string) => string]>([
      ['a weakened ETag', (etag) => `W/${etag}`],
      ['a list with the ETag', (etag) => `"outdated", ${etag}`],
      ['a list with the weakened ETag', (etag) => `"outdated",W/${etag} , "other"`],
      ['any ETag', () => '*'],
    ])('answers 304 to %s', async (_name, getIfNoneMatch) => {
      const response = await download({ ifNoneMatch: getIfNoneMatch(await getEtag()) });

      expect(response.statusCode).toBe(304);
    });

    it.each<[string, (etag: string) => string]>([
      ['an outdated ETag', () => '"outdated"'],
      ['a list of outdated ETags', () => '"outdated", W/"other"'],
      ['an ETag without its quotes', (etag) => etag.slice(1, -1)],
      ['an empty header', () => ''],
    ])('sends the whole dictionary to %s', async (_name, getIfNoneMatch) => {
      const response = await download({ ifNoneMatch: getIfNoneMatch(await getEtag()) });

      expect(response.statusCode).toBe(200);
      expect(Gaddag.deserialize(new Uint8Array(response.body as Buffer)).has('cat')).toBe(true);
    });

    it('sends the whole dictionary when the client asks to bypass caches', async () => {
      const response = await download({ cacheControl: 'no-cache', ifNoneMatch: await getEtag() });

      expect(response.statusCode).toBe(200);
    });

    it('answers 304 to a browser that revalidates with max-age=0', async () => {
      const response = await download({ cacheControl: 'max-age=0', ifNoneMatch: await getEtag() });

      expect(response.statusCode).toBe(304);
    });

    it('tells the encodings apart', async () => {
      const response = await download({ acceptEncoding: 'gzip', ifNoneMatch: await getEtag('identity') });

      expect(response.statusCode).toBe(200);
      expect(response.headers.ETag).not.toBe(await getEtag('identity'));
    });

    it('sends a rebuilt dictionary only when its words changed', async () => {
      const etag = await getEtag();

      // Every request gets a new Gaddag here, so the ETag comes from the contents and survives a restart.
      expect((await download({ ifNoneMatch: etag })).statusCode).toBe(304);

      get.mockImplementation(() => Promise.resolve(Gaddag.fromArray(['dog'])));

      expect((await download({ ifNoneMatch: etag })).statusCode).toBe(200);
    });
  });

  describe('compact format', () => {
    it.each([['gzip'], ['identity']])('serves it as %s', async (acceptEncoding) => {
      const response = await download({ acceptEncoding, format: 'compact' });
      const body = response.body as Buffer;
      const bytes = acceptEncoding === 'gzip' ? gunzipSync(body) : body;

      expect(response.statusCode).toBe(200);
      expect(Gaddag.deserializeCompact(new Uint8Array(bytes)).has('cat')).toBe(true);
    });

    it('answers 304 to a client holding it', async () => {
      const { headers } = await download({ acceptEncoding: 'gzip', format: 'compact' });
      const ifNoneMatch = headers.ETag as string;

      const response = await download({ acceptEncoding: 'gzip', format: 'compact', ifNoneMatch });

      expect(response.statusCode).toBe(304);
    });

    it.each([['gzip'], ['identity']])('is told apart from the full one as %s', async (acceptEncoding) => {
      const gaddag = Gaddag.fromArray(['cat']);
      get.mockImplementation(() => Promise.resolve(gaddag));
      const full = await download({ acceptEncoding });

      const response = await download({
        acceptEncoding,
        format: 'compact',
        ifNoneMatch: full.headers.ETag as string,
      });

      expect(response.statusCode).toBe(200);
      expect(response.headers.ETag).not.toBe(full.headers.ETag);
    });
  });

  describe('content negotiation', () => {
    it.each([
      ['gzip'],
      ['gzip, deflate, br'],
      ['GZIP'],
      ['x-gzip'],
      ['gzip;q=1.0'],
      ['gzip ; q=0.5'],
      ['*'],
      ['deflate, *;q=0.1'],
      ['*;q=0, gzip'],
    ])('compresses for Accept-Encoding: %s', async (acceptEncoding) => {
      const response = await download({ acceptEncoding });

      expect(response.headers['Content-Encoding']).toBe('gzip');
      expect(Gaddag.deserialize(new Uint8Array(gunzipSync(response.body as Buffer))).has('cat')).toBe(true);
      expect(logEvent.mock.calls[0][0]).toMatchObject({ encoding: 'gzip' });
    });

    it.each([
      [''],
      ['deflate, br'],
      ['identity'],
      ['gzip;q=0'],
      ['gzip;q=0.0'],
      ['gzip; Q=0'],
      ['*;q=0'],
      ['*;q=0.000'],
      ['*, gzip;q=0'],
      ['gzip;q=0, *'],
    ])('serves identity for Accept-Encoding: %s', async (acceptEncoding) => {
      const response = await download({ acceptEncoding });

      expect(response.headers['Content-Encoding']).toBeUndefined();
      expect(Gaddag.deserialize(new Uint8Array(response.body as Buffer)).has('cat')).toBe(true);
      expect(response.headers.Vary).toBe('Accept-Encoding');
    });

    it('serves identity without the header', async () => {
      const response = await download();

      expect(response.headers['Content-Encoding']).toBeUndefined();
    });

    it('reads a repeated header', async () => {
      const response = await download({ acceptEncoding: ['deflate', 'gzip'] });

      expect(response.headers['Content-Encoding']).toBe('gzip');
    });
  });

  describe('caching per in-memory dictionary', () => {
    it('serializes once for identity', async () => {
      const gaddag = Gaddag.fromArray(['cat']);
      const serialize = spyOn(gaddag, 'serialize');
      get.mockImplementation(() => Promise.resolve(gaddag));

      const [first, second] = [await download(), await download()];

      expect(first.body).toBe(second.body);
      expect(serialize).toHaveBeenCalledTimes(1);
    });

    it('compresses once even for concurrent requests', async () => {
      const gaddag = Gaddag.fromArray(['cat']);
      const serialize = spyOn(gaddag, 'serialize');
      get.mockImplementation(() => Promise.resolve(gaddag));

      const [first, second] = await Promise.all([
        download({ acceptEncoding: 'gzip' }),
        download({ acceptEncoding: 'gzip' }),
      ]);

      expect(first.body).toBe(second.body);
      expect(serialize).toHaveBeenCalledTimes(1);
    });

    it('produces a new variant for a rebuilt dictionary', async () => {
      await download({ acceptEncoding: 'gzip' });
      get.mockImplementation(() => Promise.resolve(Gaddag.fromArray(['dog'])));

      const response = await download({ acceptEncoding: 'gzip' });

      expect(Gaddag.deserialize(new Uint8Array(gunzipSync(response.body as Buffer))).has('dog')).toBe(true);
    });

    it('evicts a failed compression so the next request retries', async () => {
      const gaddag = Gaddag.fromArray(['cat']);
      spyOn(gaddag, 'serialize').mockImplementationOnce(() => 1 as never);
      get.mockImplementation(() => Promise.resolve(gaddag));

      const failed = await download({ acceptEncoding: 'gzip' });
      const retried = await download({ acceptEncoding: 'gzip' });

      expect(failed.statusCode).toBe(500);
      expect(logError).toHaveBeenCalledTimes(1);
      expect(retried.statusCode).toBe(200);
      expect(Gaddag.deserialize(new Uint8Array(gunzipSync(retried.body as Buffer))).has('cat')).toBe(true);
    });
  });
});

interface DownloadOptions {
  acceptEncoding?: string[] | string;
  cacheControl?: string;
  format?: string;
  ifNoneMatch?: string;
  locale?: string;
}

async function getEtag(acceptEncoding?: string): Promise<string> {
  const response = await download({ acceptEncoding });
  return response.headers.ETag as string;
}

async function download({
  acceptEncoding,
  cacheControl,
  format,
  ifNoneMatch,
  locale = Locale.EN_US,
}: DownloadOptions = {}) {
  const response = createApiResponse();
  const headers = {
    'accept-encoding': acceptEncoding,
    'cache-control': cacheControl,
    'if-none-match': ifNoneMatch,
  };

  await handler(createApiRequest({ headers: headers as never, method: 'GET', query: { format, locale } }), response);

  return response;
}
