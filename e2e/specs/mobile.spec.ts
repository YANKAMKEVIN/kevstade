import { expect, test } from '@playwright/test';
import { hooks, tid, waitScreen, watchErrors } from './helpers';

test.describe('téléphone en paysage', () => {
  test('commandes tactiles, ratio de pixels plafonné, pas de défilement horizontal', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');
    await waitScreen(page, 'title');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);

    await tid(page, 'friendly').click();
    await waitScreen(page, 'friendly');
    await tid(page, 'friendly-go').click();
    await waitScreen(page, 'match');
    await expect(page.locator('[data-testid=touch]')).toBeVisible();
    await expect(page.locator('.tb--tir')).toBeVisible();

    // iPhone 13 : devicePixelRatio 3, plafonné à 2 en qualité automatique.
    const px = await page.evaluate(() => {
      const c = document.getElementById('game') as HTMLCanvasElement;
      return { dpr: window.devicePixelRatio, w: c.width, cw: c.clientWidth };
    });
    expect(px.dpr).toBe(3);
    expect(px.w).toBeLessThanOrEqual(Math.round(px.cw * 2) + 1);
    expect(px.w).toBeGreaterThan(px.cw);

    const zone = (await page.locator('.touch__stick-zone').boundingBox())!;
    await page.touchscreen.tap(zone.x + 60, zone.y + zone.height - 60);
    const tir = page.locator('.tb--tir');
    await tir.dispatchEvent('pointerdown', { pointerId: 3 });
    await page.waitForTimeout(250);
    await tir.dispatchEvent('pointerup', { pointerId: 3 });

    await hooks(page, (h) => h.simulateRest());
    await waitScreen(page, 'result');
    expect(errors).toEqual([]);
  });
});
