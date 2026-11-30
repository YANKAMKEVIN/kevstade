import { expect, test, type Page } from '@playwright/test';
import { hooks, tid, waitScreen, watchErrors } from './helpers';

/**
 * Captures de référence de l'interface (écrans DOM) : titre, emplacements, nouvelle carrière,
 * onglets du hub, options, aide, avant-match, pause, résultat. Carrière rendue déterministe :
 * hasard du navigateur remplacé par un générateur à graine fixe, horloge figée.
 * Le canvas du match est caché quand il passe derrière l'interface ; sur la pause, le match figé
 * reste visible sous le flou (graine fixe, donc la même image).
 * Mise à jour volontaire : npm run e2e:visual:update (puis relire les images).
 */
async function deterministic(page: Page): Promise<void> {
  await page.clock.setFixedTime(new Date('2026-06-01T12:00:00Z'));
  await page.addInitScript(() => {
    let s = 20260601;
    Math.random = () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  });
}

/** Canvas du match (plein écran, derrière l'interface) et notifications éphémères cachés. */
const HIDE = '#game { visibility: hidden !important; } .toasts { display: none !important; }';

/** Attend polices et illustrations, puis compare l'écran entier. */
async function shot(page: Page, name: string): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((i) => (i.complete ? null : i.decode().catch(() => null))));
  });
  await page.waitForTimeout(350); // fondu d'entrée de l'écran (.25 s)
  await expect(page).toHaveScreenshot(`ui-${name}.png`, { animations: 'disabled', caret: 'hide', style: HIDE });
}

async function career(page: Page): Promise<void> {
  await tid(page, 'new-career').click();
  await waitScreen(page, 'slots');
  await tid(page, 'slot-new-0').click();
  await waitScreen(page, 'new-career');
  await tid(page, 'start-career').click();
  await waitScreen(page, 'hub');
}

test.describe('interface : captures de référence', () => {
  test.beforeEach(async ({ page }) => {
    await deterministic(page);
  });

  test('titre, aide, options, emplacements, nouvelle carrière', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');
    await waitScreen(page, 'title');
    await shot(page, 'titre');
    await tid(page, 'help').click();
    await waitScreen(page, 'help');
    await shot(page, 'aide');
    await page.locator('[data-act="title"]').first().click();
    await tid(page, 'options').click();
    await waitScreen(page, 'options');
    await shot(page, 'options');
    await tid(page, 'options-back').click();
    await tid(page, 'new-career').click();
    await waitScreen(page, 'slots');
    await shot(page, 'emplacements');
    await tid(page, 'slot-new-0').click();
    await waitScreen(page, 'new-career');
    await shot(page, 'nouvelle-carriere');
    expect(errors).toEqual([]);
  });

  test('hub de carrière : accueil, effectif, tactique, mercato, classement, club', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');
    await waitScreen(page, 'title');
    await career(page);
    await shot(page, 'hub-accueil');
    for (const tab of ['effectif', 'tactique', 'mercato', 'classement', 'club']) {
      await tid(page, `tab-${tab}`).click();
      await shot(page, `hub-${tab}`);
    }
    expect(errors).toEqual([]);
  });

  test('bandeau de sauvegarde restaurée sur le titre', async ({ page }) => {
    await page.goto('/');
    await waitScreen(page, 'title');
    await career(page);
    await tid(page, 'quit').click();
    await tid(page, 'continue').click();
    await waitScreen(page, 'hub');
    await tid(page, 'quit').click();
    await waitScreen(page, 'title');
    await page.evaluate(() => localStorage.setItem('kevstade.slot0', 'abîmé'));
    await page.reload();
    await waitScreen(page, 'title');
    await expect(tid(page, 'save-notice')).toBeVisible();
    await shot(page, 'titre-bandeau');
  });

  test('match amical : avant-match, pause, résultat', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');
    await waitScreen(page, 'title');
    await tid(page, 'friendly').click();
    await waitScreen(page, 'friendly');
    await shot(page, 'match-amical');
    await tid(page, 'friendly-go').click();
    await waitScreen(page, 'match');
    await tid(page, 'pause').click();
    await expect(tid(page, 'resume')).toBeVisible();
    await shot(page, 'pause');
    await hooks(page, (h) => h.simulateRest());
    await waitScreen(page, 'result');
    await shot(page, 'resultat');
    expect(errors).toEqual([]);
  });
});
