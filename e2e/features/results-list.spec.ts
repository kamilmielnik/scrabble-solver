import { type Locator, expect, test } from '@playwright/test';

import * as Lib from '../lib';

const LONG_RACK = 'aeiorst';

test.describe('Results list in a real layout', () => {
  test.beforeEach(async ({ page }) => {
    await Lib.preferKeyboardInput(page);
    await Lib.routeDefinitions(page, ['a definition']);
  });

  test.describe('desktop', () => {
    test.beforeEach(async ({ page }) => {
      await Lib.visitIndex(page);
      await Lib.typeRack(page, LONG_RACK);
      await Lib.solve(page);
      await Lib.waitForResultsToBeMeasured(page);
    });

    test('scrolls back to the first result when a sort changes the results', async ({ page }) => {
      const results = page.getByTestId('results');
      const list = getList(results);
      await list.evaluate((element) => {
        element.scrollTop = element.scrollHeight;
      });

      await results.getByRole('button', { name: 'Points', exact: true }).click();

      await expect.poll(() => getScrollTop(list)).toBe(0);
    });

    test('renders only the rows in view', async ({ page }) => {
      const list = getList(page.getByTestId('results'));
      const scrollHeight = await list.evaluate((element) => element.scrollHeight);
      const rowHeight = (await Lib.getResult(page, 0).boundingBox())?.height ?? 0;

      expect(scrollHeight / rowHeight).toBeGreaterThan(await Lib.getResults(page).count());
    });

    test('renders the last rows after scrolling to the end', async ({ page }) => {
      const firstWord = await Lib.getResult(page, 0).getAttribute('aria-label');
      const list = getList(page.getByTestId('results'));
      await list.evaluate((element) => element.scrollTo({ top: element.scrollHeight }));

      await expect(Lib.getResult(page, 0)).not.toHaveAttribute('aria-label', firstWord ?? '');
      await expect(Lib.getResults(page).last()).toBeInViewport();
    });

    test('keeps the columns below the header when the list gets a scrollbar that takes space', async ({ page }) => {
      const results = page.getByTestId('results');
      const headerButton = results.getByRole('button', { name: 'Points', exact: true });
      const points = Lib.getResult(page, 0).getByTestId('points');
      const centerBefore = await getCenterX(points);
      expect(centerBefore).toBeCloseTo(await getCenterX(headerButton), 0);

      // Headless browsers only have overlay scrollbars. A border narrows the rows' containing block the same way.
      const list = getList(results);
      const widthBefore = await list.evaluate((element) => element.clientWidth);
      await list.evaluate((element) => {
        element.style.transition = 'none';
        element.style.borderInlineEnd = '10px solid';
      });
      expect(await list.evaluate((element) => element.clientWidth)).toBe(widthBefore - 10);

      expect(await getCenterX(points)).toBeCloseTo(centerBefore, 0);
      expect(centerBefore).toBeCloseTo(await getCenterX(headerButton), 0);
    });

    test('previews a row reached by scrolling', async ({ page }) => {
      const list = getList(page.getByTestId('results'));
      await list.evaluate((element) => element.scrollTo({ top: element.scrollHeight }));
      const lastRow = Lib.getResults(page).last();
      await expect(lastRow).toBeInViewport();
      await lastRow.hover();

      await expect(lastRow).toHaveAttribute('aria-current', 'true');
      await expect(page.locator('[role="mark"]').first()).toBeVisible();
    });
  });

  test.describe('compact', () => {
    test.use({ viewport: { width: 800, height: 900 } });

    test('opens the modal scrolled to the picked result', async ({ page }) => {
      await Lib.visitIndex(page);
      await Lib.typeRack(page, LONG_RACK);
      await Lib.solve(page);

      for (let step = 0; step < 40; ++step) {
        await page.getByRole('button', { name: 'Next', exact: true }).click();
      }

      await Lib.openResultsModal(page);

      await expect(Lib.getOpenModal(page).locator('[aria-current="true"]')).toBeInViewport({ ratio: 1 });
    });

    test('scrolls to the result that a sort picks', async ({ page }) => {
      await Lib.visitIndex(page);
      await Lib.typeRack(page, LONG_RACK);
      await Lib.solve(page);
      await Lib.openResultsModal(page);
      const modal = Lib.getOpenModal(page);
      await Lib.getModalResult(page, 2).click();
      await expect(Lib.getModalResult(page, 2)).toHaveAttribute('aria-current', 'true');

      await modal.getByRole('button', { name: 'Points', exact: true }).click();

      await expect(modal.locator('[aria-current="true"]')).toBeInViewport({ ratio: 1 });
    });
  });
});

async function getCenterX(locator: Locator): Promise<number> {
  const box = await locator.boundingBox();

  if (!box) {
    throw new Error('Expected the element to be visible');
  }

  return box.x + box.width / 2;
}

function getList(results: Locator): Locator {
  return results.locator('[role="list"]');
}

function getScrollTop(list: Locator): Promise<number> {
  return list.evaluate((element) => element.scrollTop);
}
