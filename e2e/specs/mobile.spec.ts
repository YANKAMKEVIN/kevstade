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

  test('écran titre : rien n’est coupé en haut, même avec le bandeau de sauvegarde', async ({ page }) => {
    const errors = watchErrors(page);
    await page.addInitScript(() => localStorage.setItem('kevstade.slot1', 'cassé'));
    await page.goto('/');
    await waitScreen(page, 'title');
    await expect(tid(page, 'save-notice')).toBeVisible();
    // Défilement tout en haut : le bandeau et le logo commencent dans l'écran (rien hors de portée).
    const tops = await page.evaluate(() => {
      document.querySelector('.screen')!.scrollTo(0, 0);
      const top = (s: string) => document.querySelector(s)!.getBoundingClientRect().top;
      return { notice: top('.notice'), kicker: top('.title__logo .kicker') };
    });
    expect(tops.notice).toBeGreaterThanOrEqual(0);
    expect(tops.kicker).toBeGreaterThan(0);
    // Bouton COMPRIS assez grand pour un doigt (44 px), fermé d'un toucher.
    const ok = tid(page, 'save-notice-ok');
    expect((await ok.boundingBox())!.height).toBeGreaterThanOrEqual(43.5); // arrondi du moteur de rendu
    await ok.tap();
    await expect(tid(page, 'save-notice')).toHaveCount(0);
    // Le menu reste atteignable en faisant défiler l'écran.
    await tid(page, 'friendly').scrollIntoViewIfNeeded();
    await expect(tid(page, 'friendly')).toBeInViewport();
    expect(errors).toEqual([]);
  });

  test('cibles tactiles : sélecteurs des options de 44 px', async ({ page }) => {
    await page.goto('/');
    await waitScreen(page, 'title');
    await tid(page, 'options').tap();
    await waitScreen(page, 'options');
    const heights = await page.locator('[data-act="opt-seg"]').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
    expect(heights.length).toBeGreaterThan(6);
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(43.5);
    // Un toucher change bien le réglage.
    await page.locator('[data-key="matchLength"][data-val="court"]').tap();
    await expect(page.locator('[data-key="matchLength"][data-val="court"]')).toHaveClass(/on/);
  });
});
