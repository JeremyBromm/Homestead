import { expect, test, type Page } from '@playwright/test';

/** Text that only three.js's own code contains. */
const THREE = 'THREE.WebGLRenderer';

/**
 * The scripts kept for offline use that contain three.js. Read all at once: the 2D map
 * redraws every frame, and without a graphics card each wait in the page is slow.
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
