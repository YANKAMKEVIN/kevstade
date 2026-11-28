import { expect, test } from '@playwright/test';
import { hooks, newCareer, tid, waitScreen, watchErrors } from './helpers';

type CacheHooks = { summaryLoads: () => number };
const loads = (page: import('@playwright/test').Page): Promise<number> =>
  page.evaluate(() => (window.__kevstade as CacheHooks).summaryLoads());

test.describe('écran titre : emplacements en cache', () => {
  test('les emplacements ne sont pas relus à chaque passage sur le titre ; sauvegarde et effacement mis à jour', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');
    await waitScreen(page, 'title');
    expect(await loads(page)).toBe(3); // une lecture par emplacement au démarrage
    await newCareer(page);
    await tid(page, 'quit').click();
    await waitScreen(page, 'title');
    await expect(tid(page, 'continue')).toContainText('saison 1');
    // Allers-retours : aide, options, emplacements… sans aucune relecture.
    for (let i = 0; i < 3; i++) {
      await tid(page, 'help').click();
      await waitScreen(page, 'help');
      await page.locator('[data-act="title"]').first().click();
      await waitScreen(page, 'title');
      await tid(page, 'new-career').click();
      await waitScreen(page, 'slots');
      await page.locator('[data-act="title"]').first().click();
      await waitScreen(page, 'title');
    }
    expect(await loads(page)).toBe(3);
    // Effacement (double appui) : l'emplacement redevient vide, toujours sans relecture.
    await tid(page, 'new-career').click();
    await waitScreen(page, 'slots');
    const del = page.locator('[data-act="delete-slot"][data-slot="0"]');
    await del.click();
    await del.click();
    await expect(tid(page, 'slot-new-0')).toBeVisible();
    await page.locator('[data-act="title"]').first().click();
    await waitScreen(page, 'title');
    await expect(tid(page, 'continue')).toHaveCount(0);
    expect(await loads(page)).toBe(3);
    expect(await hooks(page, (h) => h.storageKeys().filter((k) => k.startsWith('kevstade.slot0')))).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('une carrière créée dans un autre onglet apparaît sur le titre sans recharger', async ({ page, context }) => {
    await page.goto('/');
    await waitScreen(page, 'title');
    await expect(tid(page, 'continue')).toHaveCount(0);
    const other = await context.newPage();
    await other.goto('/');
    await waitScreen(other, 'title');
    await newCareer(other);
    await tid(other, 'quit').click();
    await waitScreen(other, 'title');
    // Événement « storage » : le premier onglet oublie son cache et redessine le titre.
    await expect(tid(page, 'continue')).toBeVisible();
    expect(await loads(page)).toBeGreaterThan(3); // relu après l'événement de l'autre onglet
    await other.close();
  });
});
