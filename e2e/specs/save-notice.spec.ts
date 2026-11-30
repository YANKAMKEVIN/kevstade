import { expect, test, type Page } from '@playwright/test';
import { hooks, newCareer, tid, waitScreen, watchErrors } from './helpers';

/**
 * Bandeau de l'écran titre : la lecture des emplacements restaure la copie de secours en silence
 * (ou trouve un emplacement illisible, affiché vide sinon). Le joueur doit en être averti.
 */

/** Carrière sauvegardée deux fois (la première devient la copie de secours), retour au titre. */
async function careerWithBackup(page: Page): Promise<void> {
  await page.goto('/');
  await waitScreen(page, 'title');
  await newCareer(page);
  await tid(page, 'quit').click();
  await waitScreen(page, 'title');
  await tid(page, 'continue').click();
  await waitScreen(page, 'hub');
  await tid(page, 'quit').click();
  await waitScreen(page, 'title');
}

test.describe('écran titre : bandeau des incidents de sauvegarde', () => {
  test('aucun bandeau quand tout va bien', async ({ page }) => {
    const errors = watchErrors(page);
    await careerWithBackup(page);
    await page.reload();
    await waitScreen(page, 'title');
    await expect(tid(page, 'save-notice')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('copie de secours restaurée : bandeau annoncé, fermé au clavier, focus rendu au menu', async ({ page }) => {
    const errors = watchErrors(page);
    await careerWithBackup(page);
    await page.evaluate(() => localStorage.setItem('kevstade.slot0', 'abîmé'));
    await page.reload();
    await waitScreen(page, 'title');
    const notice = page.getByRole('status');
    await expect(notice).toBeVisible();
    await expect(notice).toContainText('Emplacement 1');
    await expect(notice).toContainText('copie de secours a été restaurée');
    await expect(notice).toHaveAttribute('aria-live', 'polite');
    // Bouton atteignable au clavier, puis Entrée.
    const ok = tid(page, 'save-notice-ok');
    await ok.focus();
    await page.keyboard.press('Enter');
    await expect(tid(page, 'save-notice')).toHaveCount(0);
    await expect(tid(page, 'continue')).toBeFocused();
    // Il ne revient pas en naviguant, et la carrière est intacte.
    await tid(page, 'help').click();
    await waitScreen(page, 'help');
    await page.locator('[data-act="title"]').first().click();
    await waitScreen(page, 'title');
    await expect(tid(page, 'save-notice')).toHaveCount(0);
    await tid(page, 'continue').click();
    await waitScreen(page, 'hub');
    expect(await hooks(page, (h) => h.career()?.season)).toBe(1);
    expect(errors).toEqual([]);
  });

  test('emplacement illisible : bandeau d’alerte et emplacement marqué au lieu d’être « vide »', async ({ page }) => {
    const errors = watchErrors(page);
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('init')) {
        sessionStorage.setItem('init', '1');
        localStorage.setItem('kevstade.slot1', '{"v":2,"sum":"zzz","data":"{}"}');
      }
    });
    await page.goto('/');
    await waitScreen(page, 'title');
    const notice = tid(page, 'save-notice');
    await expect(notice).toHaveClass(/notice--mauvaise/);
    await expect(notice).toContainText('Emplacement 2');
    await expect(notice).toContainText('illisible');
    await expect(notice).toContainText('Somme de contrôle invalide');
    await tid(page, 'save-notice-ok').click();
    await expect(notice).toHaveCount(0);
    await tid(page, 'new-career').click();
    await waitScreen(page, 'slots');
    await expect(tid(page, 'slot-unreadable-1')).toBeVisible();
    await expect(tid(page, 'slot-new-1')).toContainText('remplacera');
    await expect(tid(page, 'slot-new-0')).toContainText('Vide');
    // Commencer une carrière à cet emplacement le remplace : plus aucune marque.
    await tid(page, 'slot-new-1').click();
    await waitScreen(page, 'new-career');
    await tid(page, 'start-career').click();
    await waitScreen(page, 'hub');
    await tid(page, 'quit').click();
    await waitScreen(page, 'title');
    await expect(notice).toHaveCount(0);
    await tid(page, 'new-career').click();
    await expect(tid(page, 'slot-load-1')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('le bandeau ne masque ni le logo ni le menu', async ({ page }) => {
    await careerWithBackup(page);
    await page.evaluate(() => localStorage.setItem('kevstade.slot0', 'abîmé'));
    await page.reload();
    await waitScreen(page, 'title');
    const n = (await tid(page, 'save-notice').boundingBox())!;
    for (const sel of ['.title__logo .kicker', '[data-testid=continue]']) {
      const b = (await page.locator(sel).boundingBox())!;
      expect(b.y >= n.y + n.height || b.y + b.height <= n.y, `${sel} chevauche le bandeau`).toBe(true);
    }
  });
});
