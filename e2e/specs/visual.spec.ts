import { expect, test } from '@playwright/test';
import { watchErrors } from './helpers';

/**
 * Captures de référence du rendu Canvas : scènes de match figées (graine fixe, pas de temps
 * fixe, aucun effet aléatoire) servies par scenes.html. Une différence au-delà de la
 * tolérance signale un changement visuel du terrain, des tribunes, des joueurs ou du ballon.
 * Mise à jour volontaire : npm run e2e:visual:update (puis relire les images).
 */
const SCENES = ['coup-envoi', 'jeu-d2', 'but', 'etoiles-nuit'] as const;

test.describe('rendu Canvas : captures de référence', () => {
  for (const name of SCENES) {
    test(`scène « ${name} »`, async ({ page }) => {
      const errors = watchErrors(page);
      await page.goto(`scenes.html?scene=${name}`);
      await page.waitForFunction(() => window.__sceneReady === true, null, { timeout: 30_000 });
      const info = await page.evaluate(() => window.__sceneInfo as { phase: string });
      if (name === 'but') expect(info.phase).toBe('goal');
      await expect(page.locator('#scene')).toHaveScreenshot(`${name}.png`);
      expect(errors).toEqual([]);
    });
  }

  test('la même scène rendue deux fois donne exactement la même image', async ({ page }) => {
    const shot = async () => {
      await page.goto('scenes.html?scene=jeu-d2');
      await page.waitForFunction(() => window.__sceneReady === true);
      return page.locator('#scene').screenshot();
    };
    const a = await shot();
    const b = await shot();
    expect(a.equals(b)).toBe(true);
  });
});
