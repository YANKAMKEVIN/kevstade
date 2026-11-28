import { expect, test } from '@playwright/test';
import { hooks, newCareer, tid, waitScreen, watchErrors } from './helpers';

test.describe('smoke', () => {
  test('l’écran titre se charge sans erreur', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');
    await waitScreen(page, 'title');
    await expect(page.locator('.title__logo .name')).toContainText('LIGUE');
    await expect(page.locator('#loader')).toHaveClass(/done/);
    await expect(tid(page, 'new-career')).toBeVisible();
    await expect(tid(page, 'friendly')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('une sauvegarde totalement corrompue ne bloque pas le jeu', async ({ page }) => {
    const errors = watchErrors(page);
    await page.addInitScript(() => {
      localStorage.setItem('kevstade.slot0', '{"v":2,"sum":"zzz","data":"pas du json');
      localStorage.setItem('kevstade.settings', '{"master":"fort","quality":"ultra"');
    });
    await page.goto('/');
    await waitScreen(page, 'title');
    await expect(tid(page, 'continue')).toHaveCount(0);
    await tid(page, 'new-career').click();
    await expect(tid(page, 'slot-new-0')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('la copie de secours est restaurée quand l’emplacement principal est abîmé', async ({ page }) => {
    await page.goto('/');
    await waitScreen(page, 'title');
    await newCareer(page);
    // Deux sauvegardes successives : la première devient la copie de secours.
    await tid(page, 'quit').click();
    await waitScreen(page, 'title');
    await tid(page, 'continue').click();
    await waitScreen(page, 'hub');
    await tid(page, 'quit').click();
    await waitScreen(page, 'title');
    await page.evaluate(() => localStorage.setItem('kevstade.slot0', 'abîmé'));
    await page.reload();
    await waitScreen(page, 'title');
    // Le titre relit les emplacements : la copie de secours est restaurée, et le bandeau le dit.
    await expect(tid(page, 'continue')).toBeVisible();
    await expect(tid(page, 'save-notice')).toContainText('copie de secours');
    expect(await page.evaluate(() => localStorage.getItem('kevstade.slot0')?.startsWith('{'))).toBe(true);
    await tid(page, 'continue').click();
    await waitScreen(page, 'hub');
    expect(await hooks(page, (h) => h.career()?.season)).toBe(1);
  });

  test('sans stockage (navigation privée stricte) le jeu reste jouable', async ({ page }) => {
    const errors = watchErrors(page);
    await page.addInitScript(() => {
      const deny = (): never => {
        throw new DOMException('refusé', 'SecurityError');
      };
      Object.defineProperty(window, 'localStorage', { get: deny, configurable: true });
    });
    await page.goto('/');
    await waitScreen(page, 'title');
    await newCareer(page);
    await tid(page, 'tab-effectif').click();
    await expect(tid(page, 'squad')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('les réglages abîmés sont nettoyés (pas de NaN dans WebAudio)', async ({ page }) => {
    const errors = watchErrors(page);
    await page.addInitScript(() => localStorage.setItem('kevstade.settings', JSON.stringify({ master: null, music: 'x', sfx: 7, quality: 'ultra' })));
    await page.goto('/');
    await waitScreen(page, 'title');
    await page.mouse.click(10, 10); // débloque l'audio
    await tid(page, 'options').click();
    await waitScreen(page, 'options');
    expect(errors).toEqual([]);
    expect(await hooks(page, (h) => h.storageKeys().includes('kevstade.settings'))).toBe(true);
  });
});
