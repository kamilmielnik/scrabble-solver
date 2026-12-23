import { type Page, expect, test } from '@playwright/test';
import { readFileSync } from 'fs';

import * as Lib from '../lib';

/** Rendered by `training/board-reader/render_fixture.py`. "?" is a blank, whose letter the image does not show. */
const IMAGE = 'packages/scrabble-solver/src/test/board.jpg';
const TILES = Array.from('jumzp?otoedrisaquickee?vy');
const ERROR_COLOR = 'rgb(247, 69, 69)';
const INACTIVE_COLOR = 'rgb(205, 205, 205)';

test.describe('Filling the board from an image', () => {
  test.beforeEach(async ({ page }) => {
    await Lib.preferKeyboardInput(page);
    // An image picked before hydration is lost, because nothing listens to the input yet
    await Lib.visitIndexUntilIdle(page);
  });

  test('reads an uploaded image, keeps the rack, and solves', async ({ page }) => {
    await Lib.typeBoard(page, 'old', 'horizontal');
    await Lib.typeRack(page, 'sat');
    const fileChooser = page.waitForEvent('filechooser');
    await getButton(page).click();
    await (await fileChooser).setFiles(IMAGE);

    await expectTilesFromImage(page);
    await expect(Lib.getRackTile(page, 0)).toHaveValue('s');
    await expect(Lib.getRackTile(page, 2)).toHaveValue('t');

    await Lib.solve(page);

    await expect(Lib.getResult(page, 0)).toBeVisible();
  });

  test('keeps a blank when its letter is typed, and warns about invalid words until then', async ({ page }) => {
    const wordsButton = page.getByLabel('Created words', { exact: true });
    await page.getByTestId('board-image-input').setInputFiles(IMAGE);
    await expectTilesFromImage(page);

    await expect(wordsButton).toHaveCSS('color', ERROR_COLOR);

    await Lib.typeBoard(page, 'h', 'horizontal', { x: 5, y: 5 });
    await Lib.typeBoard(page, 'n', 'horizontal', { x: 7, y: 11 });

    await expect(Lib.getBoardTile(page, 5, 5).locator('..')).toContainText('0');
    await expect(wordsButton).toHaveCSS('color', INACTIVE_COLOR);
  });

  test('reads an image pasted over a focused tile', async ({ page }) => {
    await Lib.getBoardTile(page, 7, 7).focus();
    await pasteImage(page);

    await expectTilesFromImage(page);
  });

  test('keeps the size of the button while the image is being read', async ({ page }) => {
    const button = getButton(page);
    const getSizes = await button.evaluateHandle((element) => {
      const sizes = new Set<string>();
      const addSize = () => {
        const { height, width } = element.getBoundingClientRect();
        sizes.add(`${width}x${height}`);
      };
      new ResizeObserver(addSize).observe(element);
      return () => Array.from(sizes);
    });
    await page.getByTestId('board-image-input').setInputFiles(IMAGE);

    await expect(button).toHaveAttribute('aria-busy', 'true');
    await expectTilesFromImage(page);
    expect(await getSizes.evaluate((get) => get())).toHaveLength(1);
  });

  test('keeps the board and explains when there is no board in the image', async ({ page }) => {
    await Lib.typeBoard(page, 'old', 'horizontal');
    await page.getByTestId('board-image-input').setInputFiles('packages/scrabble-solver/public/icons/favicon-128.png');
    const alert = page.getByRole('alert').filter({ hasText: 'Unable to find a board' });

    await expect(alert).toBeVisible({ timeout: 60_000 });
    await Lib.expectBoardCharacters(page, ['o', 'l', 'd']);

    await alert.getByRole('button', { name: 'Close' }).click();

    await expect(alert).toHaveCount(0);
  });

  test.describe('on the narrowest desktop', () => {
    test.use({ viewport: { height: 900, width: 1200 } });

    test('warns that the board is bigger than the one in the image, without covering the header', async ({ page }) => {
      const navigation = page.getByRole('navigation');
      await Lib.persistSettings(page, { game: 'super-scrabble', inputMode: 'keyboard', locale: 'en-US' });
      await Lib.visitIndexUntilIdle(page);
      await page.getByTestId('board-image-input').setInputFiles(IMAGE);
      const alert = page.getByRole('alert').filter({ hasText: 'Only a part of the board' }).locator('> *');
      await expect(alert).toBeVisible({ timeout: 60_000 });
      const { width, x } = (await alert.boundingBox())!;
      const logo = (await navigation.getByRole('link').first().boundingBox())!;
      const firstButton = (await navigation.getByRole('button').first().boundingBox())!;

      expect(x).toBeGreaterThan(logo.x + logo.width);
      expect(x + width).toBeLessThan(firstButton.x);
    });
  });

  test.describe('on a small phone', () => {
    test.use({ viewport: { height: 640, width: 320 } });

    test('reads an image picked in the menu, which has the button instead of the header', async ({ page }) => {
      const menuButton = page.getByRole('button', { name: 'Menu', exact: true });

      await expect(getButton(page)).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

      await Lib.openMenuModal(page);
      const fileChooser = page.waitForEvent('filechooser');
      await getButton(page).click();
      await (await fileChooser).setFiles(IMAGE);

      await expect(Lib.getModal(page)).toHaveCount(0);
      await expect(menuButton).toHaveAttribute('aria-busy', 'false', { timeout: 60_000 });
      await Lib.expectBoardCharacters(page, TILES);
    });
  });
});

function getButton(page: Page) {
  return page.getByRole('button', { name: 'Fill the board from an image', exact: true });
}

async function expectTilesFromImage(page: Page): Promise<void> {
  await expect(getButton(page)).toHaveAttribute('aria-busy', 'false', { timeout: 60_000 });
  await Lib.expectBoardCharacters(page, TILES);
}

/**
 * Not a `ClipboardEvent`, because Playwright's Firefox crashes when one of them carries files.
 */
async function pasteImage(page: Page): Promise<void> {
  await page.evaluate((base64) => {
    const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
    const files = [new File([bytes], 'image.jpg', { type: 'image/jpeg' })];
    const event = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', { value: { files, getData: () => '' } });
    document.activeElement?.dispatchEvent(event);
  }, readFileSync(IMAGE).toString('base64'));
}
