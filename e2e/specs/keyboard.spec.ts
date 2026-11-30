import { expect, test } from '@playwright/test';
import { hooks, tid, waitScreen, watchErrors } from './helpers';

const paused = (page: import('@playwright/test').Page) => hooks(page, (h) => h.match()?.paused);

test.describe('clavier', () => {
  test('pause à la souris puis reprise par Échap : la touche de tir ne remet plus le match en pause', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');
    await waitScreen(page, 'title');
    await tid(page, 'friendly').click();
    await tid(page, 'friendly-go').click();
    await waitScreen(page, 'match');
    await tid(page, 'pause').click();
    expect(await paused(page)).toBe(true);
    await page.keyboard.press('Escape');
    await expect.poll(() => paused(page)).toBe(false);
    // Avant : le bouton ❚❚ gardait le focus et Entrée (tir) le « cliquait ».
    for (const key of ['Enter', 'NumpadEnter', 'Space', 'KeyK', 'KeyJ']) {
      await page.keyboard.press(key);
      await page.waitForTimeout(80);
      expect(await paused(page), `${key} a mis le match en pause`).toBe(false);
    }
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
    expect(errors).toEqual([]);
  });

  test('pause au clavier : fenêtre annoncée, focus sur REPRENDRE, Entrée reprend sans tirer', async ({ page }) => {
    await page.goto('/');
    await waitScreen(page, 'title');
    await tid(page, 'friendly').click();
    await tid(page, 'friendly-go').click();
    await waitScreen(page, 'match');
    await page.keyboard.press('Escape');
    await expect.poll(() => paused(page)).toBe(true);
    await expect(page.getByRole('dialog', { name: 'PAUSE' })).toBeVisible();
    await expect(tid(page, 'resume')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect.poll(() => paused(page)).toBe(false);
    await expect(tid(page, 'resume')).toHaveCount(0);
  });

  test('les boutons montrent clairement le focus clavier', async ({ page }) => {
    await page.goto('/');
    await waitScreen(page, 'title');
    await page.keyboard.press('Tab');
    const shadow = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      return { tag: el.tagName, shadow: getComputedStyle(el).boxShadow, outline: getComputedStyle(el).outlineStyle };
    });
    expect(shadow.tag).toBe('BUTTON');
    expect(shadow.shadow !== 'none' || shadow.outline !== 'none').toBe(true);
    // Les sélecteurs d'options aussi (pas d'indicateur supprimé sans remplacement).
    await tid(page, 'options').click();
    await waitScreen(page, 'options');
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      if (await page.evaluate(() => (document.activeElement as HTMLElement).dataset.act === 'opt-seg')) break;
    }
    expect(await page.evaluate(() => (document.activeElement as HTMLElement).dataset.act)).toBe('opt-seg');
    const seg = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle);
    expect(seg).not.toBe('none');
  });
});
