import { expect, test, type Page } from '@playwright/test';

const readout = (page: Page) => page.getByRole('status', { name: 'Frame rate' });
const frames = async (page: Page) =>
  Number(/(\d+) frames/.exec((await readout(page).textContent()) ?? '')![1]);

/** Waits for drawing to stop, and returns how many frames there have been. */
async function settled(page: Page): Promise<number> {
  let before = -1;
  await expect
    .poll(
      async () => {
        const now = await frames(page);
        const same = now === before;
        before = now;
        return same && now > 0;
      },
      { intervals: [1500], timeout: 30_000 },
    )
    .toBe(true);
  return before;
}

test('draws the map and 3D only when something changes', async ({ page }) => {
  test.slow();
  await page.goto('/?fps');
  const atRest = await settled(page);
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect.poll(() => frames(page)).toBeGreaterThan(atRest);
  expect((await settled(page)) - atRest).toBeLessThan(5);

  await page.getByRole('button', { name: '3D' }).click();
  await expect(page.locator('.view3d canvas')).toBeVisible();
  await settled(page);

  // A new time of day draws a new picture.
  const before = await settled(page);
  await page.getByRole('slider', { name: 'Time of day' }).fill('19');
  await expect.poll(() => frames(page)).toBeGreaterThan(before);

  // A fly-over draws frame after frame, and stops when asked to.
  const parked = await settled(page);
  await page.getByRole('button', { name: 'Fly over' }).click();
  await expect.poll(() => frames(page), { timeout: 30_000 }).toBeGreaterThan(parked + 10);
  await page.getByRole('button', { name: 'Stop' }).click();
  await settled(page);
});

test('draws fewer pixels in 3D at low quality', async ({ page }) => {
  test.slow();
  await page.goto('/');
  await page.getByRole('button', { name: '3D' }).click();
  const canvas = page.locator('.view3d canvas');
  /** Canvas pixels for each screen point. */
  const sharpness = () =>
    canvas.evaluate((c: HTMLCanvasElement) => Math.round((c.width / c.clientWidth) * 10) / 10);
  await expect.poll(sharpness).toBe(2);
  await page.getByRole('button', { name: 'Quality: Standard' }).click();
  await expect.poll(sharpness).toBe(1);
  await page.reload();
  await page.getByRole('button', { name: '3D' }).click();
  await expect(page.getByRole('button', { name: 'Quality: Low' })).toBeVisible();
  await expect.poll(sharpness).toBe(1);
});
