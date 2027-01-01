import { expect, test, type Page } from '@playwright/test';

/** Text that only three.js's own code contains. */
const THREE = 'THREE.WebGLRenderer';

/**
 * The scripts kept for offline use that contain three.js. Read all at once: without a
 * graphics card each wait in the page is slow.
 */
const cached3d = (page: Page) =>
  page.evaluate(async (marker) => {
    const stores = await Promise.all((await caches.keys()).map((name) => caches.open(name)));
    const found = await Promise.all(
      stores.map(async (cache) => {
        const scripts = (await cache.keys()).filter((r) => r.url.endsWith('.js'));
        const texts = await Promise.all(scripts.map(async (r) => (await cache.match(r))!.text()));
        return scripts.filter((_, i) => texts[i]!.includes(marker)).map((r) => r.url);
      }),
    );
    return found.flat();
  }, THREE);

// Without a graphics card, as on the CI machine, every pixel is drawn by the processor.
test.use({ deviceScaleFactor: 1 });

test('downloads 3D only when opened, then keeps it for offline', async ({ page, context }) => {
  test.slow();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const scripts: Promise<string>[] = [];
  page.on('response', (r) => r.url().endsWith('.js') && scripts.push(r.text()));
  const downloaded3d = async () => (await Promise.all(scripts)).some((s) => s.includes(THREE));

  await page.goto('/?3d');
  await expect(page.locator('.map canvas')).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  expect(await cached3d(page)).toEqual([]);
  expect(await downloaded3d()).toBe(false);

  await page.getByRole('button', { name: '3D' }).click();
  await expect(page.locator('.view3d canvas')).toBeVisible();
  await expect.poll(() => cached3d(page)).not.toEqual([]);
  expect(await downloaded3d()).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await page.getByRole('button', { name: '3D' }).click();
  await expect(page.locator('.view3d canvas')).toBeVisible();

  await page.getByRole('button', { name: '2D' }).click();
  await expect(page.locator('.map canvas')).toBeVisible();
  expect(errors).toEqual([]);
});

test('selects by tapping in 3D, but not by turning the view', async ({ page }) => {
  test.slow();
  await page.goto('/?3d');
  await page.getByRole('button', { name: '3D' }).click();
  const canvas = page.locator('.view3d canvas');
  await expect(canvas).toBeVisible();
  // A canvas is 300 by 150 until 3D has sized it to the view.
  const full = (await page.locator('.view3d').boundingBox())!;
  await expect.poll(async () => (await canvas.boundingBox())!.height).toBeCloseTo(full.height, 0);
  const box = (await canvas.boundingBox())!;
  const middle = { x: box.width / 2, y: box.height / 2 };
  // Far off in the corner there is only grass.
  const away = { x: box.width - 12, y: 12 };
  const bar = page.getByRole('group', { name: /^Selected:/ });
  const coop = page.getByRole('group', { name: 'Selected: Coop, 15 hens' });

  // A new item lands in the middle of the view, already selected.
  await page
    .getByRole('button', { name: /coop, 15 hens/i })
    .first()
    .click();
  await expect(coop).toBeVisible();
  await canvas.click({ position: away });
  await expect(bar).toHaveCount(0);
  // Without the selection bar the view grows again, a moment after the bar has gone.
  await expect.poll(async () => (await canvas.boundingBox())!.height).toBeCloseTo(box.height, 0);
  await canvas.click({ position: middle });
  await expect(coop).toBeVisible();

  // Dragging from empty ground turns the view and leaves the selection alone.
  await page.mouse.move(box.x + away.x, box.y + away.y);
  await page.mouse.down();
  await page.mouse.move(box.x + away.x - 60, box.y + away.y + 10, { steps: 4 });
  await page.mouse.up();
  await expect(coop).toBeVisible();
});

test('shows a design in 3D', async ({ page }) => {
  test.slow();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/?3d');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.getByRole('tab', { name: 'Design' }).click();
  await page.getByRole('button', { name: 'See in 3D' }).click();
  const dialog = page.getByRole('dialog', { name: 'Our dream home' });
  const canvas = dialog.locator('canvas');
  // A canvas is 300 by 150 until 3D has sized it to the dialog.
  await expect.poll(async () => (await canvas.boundingBox())?.height ?? 0).toBeGreaterThan(200);
  // Opening the preview is enough to keep 3D for offline.
  await expect.poll(() => cached3d(page)).not.toEqual([]);

  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toHaveCount(0);
  expect(errors).toEqual([]);
});
