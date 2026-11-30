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

  test('cibles tactiles : chaque bouton de chaque écran fait au moins 44 px', async ({ page }) => {
    // Avant : RETOUR, OPTIONS, MENU, ⚙, ACHETER, AMÉLIORER… faisaient 34 px de haut au doigt.
    const petits = (ecran: string) =>
      page.evaluate((nom) => {
        const out: string[] = [];
        for (const el of document.querySelectorAll<HTMLElement>('#ui button, #ui input, #ui [data-act]')) {
          const r = el.getBoundingClientRect();
          if (!r.width || getComputedStyle(el).visibility === 'hidden') continue;
          if (Math.min(r.width, r.height) < 43.5) out.push(`${nom} : ${(el.textContent || el.dataset.act || el.tagName).trim().slice(0, 24)} ${Math.round(r.width)}×${Math.round(r.height)}`);
        }
        return out;
      }, ecran);
    const trop: string[] = [];
    await page.goto('/');
    await waitScreen(page, 'title');
    trop.push(...(await petits('titre')));
    for (const [bouton, ecran] of [['options', 'options'], ['help', 'help'], ['friendly', 'friendly']] as const) {
      await tid(page, bouton).tap();
      await waitScreen(page, ecran);
      trop.push(...(await petits(ecran)));
      await page.goto('/');
      await waitScreen(page, 'title');
    }
    await tid(page, 'new-career').tap();
    await waitScreen(page, 'slots');
    trop.push(...(await petits('emplacements')));
    await tid(page, 'slot-new-0').tap();
    await waitScreen(page, 'new-career');
    trop.push(...(await petits('nouvelle carrière')));
    await tid(page, 'start-career').tap();
    await waitScreen(page, 'hub');
    for (const onglet of ['accueil', 'effectif', 'tactique', 'mercato', 'classement', 'coupes', 'club', 'palmares', 'messages']) {
      await tid(page, `tab-${onglet}`).tap();
      await expect(tid(page, `tab-${onglet}`)).toHaveClass(/on/);
      trop.push(...(await petits(onglet)));
    }
    await tid(page, 'tab-accueil').tap();
    await tid(page, 'play-match').tap();
    await waitScreen(page, 'intro');
    trop.push(...(await petits('avant-match')));
    expect(trop).toEqual([]);
  });
});
