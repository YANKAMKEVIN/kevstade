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
    // Le bord de la vignette change au focus : au repos (focus retiré), il n'a pas le même aspect.
    const repos = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      el.blur();
      const out = { shadow: getComputedStyle(el).boxShadow, outline: getComputedStyle(el).outlineStyle };
      el.focus();
      return out;
    });
    expect(shadow.shadow !== repos.shadow || shadow.outline !== repos.outline).toBe(true);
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

  const focused = (page: import('@playwright/test').Page) =>
    page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      return { id: el.dataset.testid ?? el.dataset.act ?? el.tagName, visible: el.matches(':focus-visible') };
    });

  test('flèches entre les boutons, Échap revient sur le bouton d’où l’on venait', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');
    await waitScreen(page, 'title');
    // Premier appui : l'action principale (COUP D'ENVOI), puis le menu discret en dessous.
    await page.keyboard.press('ArrowDown');
    expect(await focused(page)).toEqual({ id: 'play', visible: true });
    await page.keyboard.press('ArrowDown');
    expect(await focused(page)).toEqual({ id: 'new-career', visible: true });
    await page.keyboard.press('ArrowDown');
    expect((await focused(page)).id).toBe('friendly');
    await page.keyboard.press('Enter');
    await waitScreen(page, 'friendly');
    // Avant : le focus retombait sur la page et tout recommençait au premier Tab.
    expect(await focused(page)).toEqual({ id: 'friendly-go', visible: true });
    await page.keyboard.press('Escape');
    await waitScreen(page, 'title');
    expect(await focused(page)).toEqual({ id: 'friendly', visible: true });
    // Retour arrière aussi, sauf dans un champ de texte.
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    expect((await focused(page)).id).toBe('new-career');
    await page.keyboard.press('Enter');
    await waitScreen(page, 'slots');
    await page.keyboard.press('Enter');
    await waitScreen(page, 'new-career');
    await page.locator('[data-testid=manager-name]').focus();
    await page.keyboard.press('Backspace');
    expect(await page.evaluate(() => document.body.dataset.screen)).toBe('new-career');
    await page.locator('[data-testid=start-career]').focus();
    await page.keyboard.press('Backspace');
    await waitScreen(page, 'slots');
    await page.keyboard.press('Escape');
    await waitScreen(page, 'title');
    // Au titre, Échap ne fait rien.
    await page.keyboard.press('Escape');
    expect(await page.evaluate(() => document.body.dataset.screen)).toBe('title');
    expect(errors).toEqual([]);
  });

  test('changer un réglage au clavier garde le focus sur le bouton choisi', async ({ page }) => {
    await page.goto('/');
    await waitScreen(page, 'title');
    await tid(page, 'options').focus();
    await page.keyboard.press('Enter');
    await waitScreen(page, 'options');
    await page.locator('[data-key="matchLength"][data-val="long"]').focus();
    await page.keyboard.press('Enter');
    const el = page.locator('[data-key="matchLength"][data-val="long"]');
    await expect(el).toHaveClass(/on/);
    await expect(el).toBeFocused();
    // Les flèches gauche et droite restent au curseur de volume.
    await page.locator('[data-key="music"]').focus();
    const avant = await page.locator('[data-key="music"]').inputValue();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('[data-key="music"]')).toBeFocused();
    expect(Number(await page.locator('[data-key="music"]').inputValue())).toBeGreaterThan(Number(avant));
  });

  test('Tab et Maj+Tab restent dans la fenêtre de pause', async ({ page }) => {
    await page.goto('/');
    await waitScreen(page, 'title');
    await tid(page, 'friendly').click();
    await tid(page, 'friendly-go').click();
    await waitScreen(page, 'match');
    await page.keyboard.press('Escape');
    await expect(tid(page, 'resume')).toBeFocused();
    const seen = new Set<string>();
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Tab');
      seen.add(await page.evaluate(() => (document.activeElement as HTMLElement).dataset.testid ?? 'dehors'));
    }
    await page.keyboard.press('Shift+Tab');
    seen.add(await page.evaluate(() => (document.activeElement as HTMLElement).dataset.testid ?? 'dehors'));
    expect([...seen].sort()).toEqual(['resume', 'sim-rest']);
    // Les flèches aussi restent dans la fenêtre.
    await tid(page, 'resume').focus();
    await page.keyboard.press('ArrowDown');
    await expect(tid(page, 'sim-rest')).toBeFocused();
  });

  test('ce qu’on tape dans les menus ne met pas le match en pause au coup d’envoi', async ({ page }) => {
    await page.goto('/');
    await waitScreen(page, 'title');
    // Échap au titre (sans effet), puis match rapide.
    await page.keyboard.press('Escape');
    await tid(page, 'friendly').click();
    await tid(page, 'friendly-go').click();
    await waitScreen(page, 'match');
    await page.waitForTimeout(300);
    expect(await paused(page)).toBe(false);
    // Entraîneur « Pierre » : le P tapé dans le champ mettait le premier match en pause.
    await page.goto('/');
    await waitScreen(page, 'title');
    await tid(page, 'new-career').click();
    await tid(page, 'slot-new-0').click();
    await waitScreen(page, 'new-career');
    await page.locator('[data-testid=manager-name]').fill('');
    await page.locator('[data-testid=manager-name]').pressSequentially('Pierre');
    await tid(page, 'start-career').click();
    await waitScreen(page, 'hub');
    await tid(page, 'play-match').click();
    await waitScreen(page, 'intro');
    await tid(page, 'kickoff').click();
    await waitScreen(page, 'match');
    await page.waitForTimeout(300);
    expect(await paused(page)).toBe(false);
    expect(await hooks(page, (h) => h.career()?.season)).toBe(1);
  });

  test('Entrée tenue (tir chargé) à la fin du match ne saute pas l’écran du résultat', async ({ page }) => {
    await page.goto('/');
    await waitScreen(page, 'title');
    await tid(page, 'friendly').click();
    await tid(page, 'friendly-go').click();
    await waitScreen(page, 'match');
    await page.keyboard.down('Enter');
    await hooks(page, (h) => h.simulateRest());
    await waitScreen(page, 'result');
    // Le focus est sur REVANCHE : la répétition de la touche tenue ne doit pas le valider.
    await expect(page.locator('[data-act="f-go"]')).toBeFocused();
    for (let i = 0; i < 3; i++) await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => document.body.dataset.screen)).toBe('result');
    // Un nouvel appui, lui, valide.
    await page.keyboard.press('Enter');
    await waitScreen(page, 'match');
  });
});
