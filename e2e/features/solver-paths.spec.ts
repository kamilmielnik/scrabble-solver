import { type Page, expect, test } from '@playwright/test';

import * as Lib from '../lib';

const LOCALES = [
  ['ca-ES', 'casa'],
  ['de-DE', 'haus'],
  ['en-GB', 'cat'],
  ['en-US', 'cat'],
  ['es-ES', 'casa'],
  ['fa-IR', 'باد'],
  ['fr-FR', 'chat'],
  ['it-IT', 'casa'],
  ['nb-NO', 'hus'],
  ['nl-NL', 'huis'],
  ['pl-PL', 'kot'],
  ['ro-RO', 'casa'],
  ['tr-TR', 'kalem'],
];

test.describe('Solver paths', () => {
  test.describe('through the server', () => {
    test('solves when no dictionary is available locally', async ({ page }) => {
      await page.route('**/api/dictionary/*', (route) => route.fulfill({ status: 503 }));
      const solveResponse = page.waitForResponse('**/api/solve');
      await Lib.visitIndex(page);
      await Lib.typeBoard(page, 'i', 'horizontal', { x: 7, y: 7 });
      await Lib.typeRack(page, 'q');
      await Lib.solve(page);
      await solveResponse;

      await expect(Lib.getResults(page)).toHaveCount(2);
      await Lib.assertResult(page, 0, 'qi', 11);
    });

    test('verifies the board when no dictionary is available locally', async ({ page }) => {
      await page.route('**/api/dictionary/*', (route) => route.fulfill({ status: 503 }));
      const verifyResponse = page.waitForResponse('**/api/verify');
      await Lib.visitIndex(page);
      await Lib.typeBoard(page, 'zvq', 'horizontal', { x: 3, y: 3 });
      await verifyResponse;
      await Lib.openWordsModal(page);

      await expect(page.getByTestId('word-3-3-horizontal').getByLabel('Invalid', { exact: true })).toBeVisible();
    });

    test('solves in a browser without web workers', async ({ page }) => {
      await page.addInitScript(() => {
        Object.defineProperty(window, 'Worker', { value: undefined });
      });
      const solveResponse = page.waitForResponse('**/api/solve');
      await solveQi(page);
      await solveResponse;

      await Lib.assertResult(page, 0, 'qi', 11);
    });

    test('solves when the worker crashes on start', async ({ page }) => {
      await page.addInitScript(() => {
        const crashingScript = URL.createObjectURL(new Blob(['throw new Error("crashed")']));
        const { Worker: RealWorker } = window;

        window.Worker = class extends RealWorker {
          public constructor() {
            super(crashingScript);
          }
        };
      });
      const solveResponse = page.waitForResponse('**/api/solve');
      await solveQi(page);
      await solveResponse;

      await Lib.assertResult(page, 0, 'qi', 11);
    });

    test('agrees with the worker on every result', async ({ page, request }) => {
      await Lib.visitIndex(page);
      await Lib.typeBoard(page, 'cat', 'horizontal', { x: 6, y: 7 });
      await Lib.typeRack(page, 's');
      await Lib.waitForCachedDictionary(page);
      await Lib.solve(page);

      const board = await page.evaluate(() => {
        return JSON.parse(JSON.parse(localStorage.getItem('scrabble-solver.board') ?? '""') as string) as unknown;
      });
      const response = await request.post('/api/solve', {
        data: { board, characters: ['s'], game: 'scrabble', locale: 'en-US' },
      });
      const serverPoints = ((await response.json()) as { points: number }[]).map(({ points }) => points);
      const workerPoints = await Lib.getResults(page).getByTestId('points').allTextContents();

      expect(workerPoints.map(Number).toSorted(byNumber)).toEqual(serverPoints.toSorted(byNumber));
    });
  });

  test.describe('in the worker', () => {
    test('solves without asking the server once the dictionary is cached', async ({ page }) => {
      await Lib.visitIndex(page);
      await Lib.typeBoard(page, 'i', 'horizontal', { x: 7, y: 7 });
      await Lib.typeRack(page, 'q');
      await Lib.waitForCachedDictionary(page);
      const solveRequests = Lib.trackRequests(page, '/api/solve');
      await Lib.solve(page);

      await expect(Lib.getResults(page)).toHaveCount(2);
      await Lib.assertResult(page, 0, 'qi', 11);
      expect(solveRequests).toEqual([]);
    });

    test('verifies without asking the server once the dictionary is cached', async ({ page }) => {
      await Lib.visitIndex(page);
      await Lib.typeRack(page, 'q');
      await Lib.waitForCachedDictionary(page);
      const verifyRequests = Lib.trackRequests(page, '/api/verify');
      await Lib.typeBoard(page, 'cat', 'horizontal', { x: 3, y: 3 });
      await Lib.openWordsModal(page);

      await expect(page.getByTestId('word-3-3-horizontal').getByLabel('Valid', { exact: true })).toBeVisible();
      expect(verifyRequests).toEqual([]);
    });

    test('keeps solving and verifying with no network at all', async ({ context, page }) => {
      await Lib.visitIndex(page);
      await Lib.typeRack(page, 's');
      await Lib.waitForCachedDictionary(page);
      await context.setOffline(true);
      await Lib.typeBoard(page, 'at', 'horizontal', { x: 7, y: 7 });
      await Lib.solve(page);

      await expect(Lib.getResult(page, 0)).toBeVisible();

      await Lib.openWordsModal(page);

      await expect(page.getByTestId('word-7-7-horizontal').getByLabel('Valid', { exact: true })).toBeVisible();
    });

    test('ends up with the results of the latest of overlapping solves', async ({ page }) => {
      await Lib.visitIndex(page);
      await Lib.typeBoard(page, 'i', 'horizontal', { x: 7, y: 7 });
      await Lib.typeRack(page, 'q');
      await Lib.waitForCachedDictionary(page);
      await page.keyboard.press('Enter');
      await Lib.getRackTile(page, 0).focus();
      await page.keyboard.type('x');
      await page.keyboard.press('Enter');

      await Lib.assertResult(page, 0, 'xi', 9);
      await expect(Lib.getResultsContainer(page)).toHaveAttribute('data-outdated', 'false');
    });

    test('downloads the dictionary of a newly picked language and solves with it', async ({ page }) => {
      await Lib.visitIndex(page);
      await Lib.openSettingsModal(page);
      await Lib.getSettingOption(page, 'Language', 'Polski').check();
      await Lib.closeModal(page);
      await Lib.waitForCachedDictionary(page, 'pl-PL');

      const solveRequests = Lib.trackRequests(page, '/api/solve');
      await Lib.typeRack(page, 'kot');
      await Lib.solve(page);

      await expect(Lib.getResult(page, 0)).toBeVisible();
      expect(solveRequests).toEqual([]);
    });

    test('plays a three-character tile with the real Catalan dictionary', async ({ page }) => {
      await Lib.preferKeyboardInput(page);
      await Lib.persistSettings(page, { game: 'scrabble', inputMode: 'keyboard', locale: 'ca-ES' });
      await Lib.visitIndex(page);
      await Lib.typeBoard(page, 'ce', 'horizontal', { x: 5, y: 7 });
      await Lib.getRackTile(page).focus();
      await page.keyboard.press('Control+KeyL');
      await page.keyboard.type('a');
      await Lib.solve(page);

      await expect(
        Lib.getResults(page)
          .and(page.getByLabel('cel·la', { exact: true }))
          .first(),
      ).toBeVisible();
    });

    for (const [locale, rack] of LOCALES) {
      test(`downloads, reads and solves with the ${locale} dictionary`, async ({ page }) => {
        await Lib.persistSettings(page, { game: 'scrabble', inputMode: 'keyboard', locale });
        await Lib.visitIndex(page);
        await page.keyboard.press('Shift');
        await Lib.waitForCachedDictionary(page, locale);
        const solveRequests = Lib.trackRequests(page, '/api/solve');
        await Lib.typeRack(page, rack);
        await Lib.solve(page);

        await expect(Lib.getResult(page, 0)).toBeVisible();
        expect(solveRequests).toEqual([]);
      });
    }
  });

  /**
   * A second tab gives the page a fresh worker, like a reload would, but keeps the
   * Cache API, which WebKit empties on reload in Playwright's ephemeral contexts.
   */
  test.describe('dictionary cache', () => {
    test('stores the dictionary built, although the server sent it compact and compressed', async ({
      page,
      request,
    }) => {
      const plainDictionary = await request.get('/api/dictionary/en-US', {
        headers: { 'Accept-Encoding': 'identity' },
      });
      await Lib.visitIndex(page);
      await page.keyboard.press('Shift');
      await Lib.waitForCachedDictionary(page);

      // It is stored in a format of its own, which is larger than the one of the server.
      const { byteLength } = await plainDictionary.body();
      expect(await page.evaluate(readCachedDictionaryLength)).toBeGreaterThan(byteLength);
    });

    test('revalidates with the stored ETag and keeps the body on a 304', async ({ context, page }) => {
      await Lib.visitIndex(page);
      await page.keyboard.press('Shift');
      await Lib.waitForCachedDictionary(page);
      // The first tab saves the dictionary, and a moment later the time it last checked it with the server. The
      // second tab skips its own check when that time is recent, so the test deletes it. Deleting it before the first
      // tab has saved it does nothing: it gets saved afterwards, and the second tab sends no request.
      await expect.poll(() => page.evaluate(isRevalidationTimeSaved)).toBe(true);
      await page.evaluate(() => caches.delete('dictionary-revalidated-at'));
      const secondTab = await context.newPage();
      const revalidation = secondTab.waitForResponse('**/api/dictionary/en-US?format=compact');
      await Lib.visitIndex(secondTab);
      await secondTab.keyboard.press('Shift');

      expect((await revalidation).status()).toBe(304);
      expect(await Lib.isDictionaryCached(secondTab)).toBe(true);
    });

    test('converts a dictionary cached by a previous app version once, and solves with it', async ({
      context,
      page,
    }) => {
      await Lib.visitIndex(page);
      await page.keyboard.press('Shift');
      await Lib.waitForCachedDictionary(page);
      const convertedLength = await page.evaluate(readCachedDictionaryLength);
      await page.evaluate(cacheLegacyDictionary);
      expect(await page.evaluate(readCachedDictionaryLength)).toBeLessThan(convertedLength);

      const secondTab = await context.newPage();
      const solveRequests = Lib.trackRequests(secondTab, '/api/solve');
      await solveQi(secondTab);

      await Lib.assertResult(secondTab, 0, 'qi', 11);
      expect(solveRequests).toEqual([]);
      await expect.poll(() => secondTab.evaluate(readCachedDictionaryLength)).toBe(convertedLength);
    });

    test('replaces a dictionary it cannot read, and solves through the server meanwhile', async ({ context, page }) => {
      await Lib.visitIndex(page);
      await page.keyboard.press('Shift');
      await Lib.waitForCachedDictionary(page);
      await page.evaluate(async () => {
        const cache = await caches.open('dictionary-api-cache');
        await cache.put('/api/dictionary/en-US', new Response('corrupt', { headers: { etag: '"corrupt"' } }));
      });
      const secondTab = await context.newPage();
      await Lib.visitIndex(secondTab);
      await Lib.typeBoard(secondTab, 'i', 'horizontal', { x: 7, y: 7 });
      await Lib.typeRack(secondTab, 'q');
      await Lib.solve(secondTab);

      await Lib.assertResult(secondTab, 0, 'qi', 11);
      await expect
        .poll(() => secondTab.evaluate(readCachedDictionaryLength), { timeout: 60_000 })
        .toBeGreaterThan('corrupt'.length);
    });
  });

  test('keeps solving with the cached dictionary when a newer one cannot be built', async ({ context, page }) => {
    await Lib.visitIndex(page);
    await page.keyboard.press('Shift');
    await Lib.waitForCachedDictionary(page);
    await page.evaluate(() => caches.delete('dictionary-revalidated-at'));
    const secondTab = await context.newPage();
    await secondTab.route('**/api/dictionary/*', (route) => route.fulfill({ body: 'corrupt', status: 200 }));
    const download = secondTab.waitForResponse('**/api/dictionary/en-US?format=compact');
    await Lib.visitIndex(secondTab);
    await secondTab.keyboard.press('Shift');
    await download;
    const solveRequests = Lib.trackRequests(secondTab, '/api/solve');
    await solveQi(secondTab);

    await Lib.assertResult(secondTab, 0, 'qi', 11);
    expect(solveRequests).toEqual([]);
  });

  test.describe('when nothing can answer', () => {
    test('shows the server error and recovers on the next solve', async ({ page }) => {
      await page.route('**/api/dictionary/*', (route) => route.fulfill({ status: 503 }));
      await page.route('**/api/solve', (route) => route.fulfill({ json: { message: 'Solver is down' }, status: 500 }));
      await solveQi(page);

      await expect(Lib.getResultsContainer(page)).toContainText('Solver is down');

      await page.unroute('**/api/solve');
      await Lib.getRackTile(page).press('Enter');

      await Lib.assertResult(page, 0, 'qi', 11);
    });

    test('shows the status of a proxy that answers with a web page', async ({ page }) => {
      await page.route('**/api/dictionary/*', (route) => route.fulfill({ status: 503 }));
      await page.route('**/api/solve', (route) => {
        return route.fulfill({ body: '<html>Bad Gateway</html>', status: 502 });
      });
      await solveQi(page);

      await expect(Lib.getResultsContainer(page)).toContainText('HTTP 502');
    });

    test('reports a lost connection', async ({ context, page }) => {
      await page.route('**/api/dictionary/*', (route) => route.fulfill({ status: 503 }));
      await Lib.visitIndex(page);
      await Lib.typeBoard(page, 'i', 'horizontal', { x: 7, y: 7 });
      await Lib.typeRack(page, 'q');
      await context.setOffline(true);
      await Lib.getRackTile(page).press('Enter');

      await expect(Lib.getResultsContainer(page)).toContainText('Network error');
    });
  });
});

function byNumber(a: number, b: number): number {
  return a - b;
}

async function solveQi(page: Page): Promise<void> {
  await Lib.visitIndex(page);
  await Lib.typeBoard(page, 'i', 'horizontal', { x: 7, y: 7 });
  await Lib.typeRack(page, 'q');
  await Lib.getRackTile(page).press('Enter');
}

async function isRevalidationTimeSaved(): Promise<boolean> {
  const cache = await caches.open('dictionary-revalidated-at');

  return typeof (await cache.match('/api/dictionary/en-US')) !== 'undefined';
}

/** In the format that the server sends in full, and with no version in the request, like app versions up to 2.19.3. */
async function cacheLegacyDictionary(): Promise<void> {
  const url = '/api/dictionary/en-US';
  const cache = await caches.open('dictionary-api-cache');
  const etag = (await cache.match(url))?.headers.get('etag') ?? '';
  const body = await (await fetch(url)).arrayBuffer();
  await cache.put(url, new Response(body, { headers: { etag } }));
}

async function readCachedDictionaryLength(): Promise<number> {
  const cache = await caches.open('dictionary-api-cache');
  const response = await cache.match('/api/dictionary/en-US');

  return (await response?.arrayBuffer())?.byteLength ?? 0;
}
