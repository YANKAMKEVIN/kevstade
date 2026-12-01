import { expect, test, type Page } from '@playwright/test';
import { hooks, tid, waitScreen, watchErrors } from './helpers';

/**
 * Manette simulée : navigator.getGamepads rend une fausse manette dont le test enfonce et
 * relâche les boutons (disposition standard : 0 = A, 1 = B, 9 = Start, 12-15 = croix).
 */
const A = 0;
const B = 1;
const START = 9;
const HAUT = 12;
const BAS = 13;
const GAUCHE = 14;
const DROITE = 15;

async function brancher(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const pad = { axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false })), connected: true, id: 'manette de test', index: 0, mapping: 'standard', timestamp: 0 };
    (window as unknown as { __pad: typeof pad }).__pad = pad;
    navigator.getGamepads = () => [pad as unknown as Gamepad, null, null, null];
  });
}

/** Appui bref : enfoncé deux images, puis relâché. */
async function appui(page: Page, b: number): Promise<void> {
  await page.evaluate((i) => ((window as unknown as { __pad: { buttons: { pressed: boolean }[] } }).__pad.buttons[i]!.pressed = true), b);
  await page.waitForTimeout(90);
  await page.evaluate((i) => ((window as unknown as { __pad: { buttons: { pressed: boolean }[] } }).__pad.buttons[i]!.pressed = false), b);
  await page.waitForTimeout(90);
}

const focused = (page: Page) => page.evaluate(() => (document.activeElement as HTMLElement).dataset.testid ?? (document.activeElement as HTMLElement).dataset.act ?? document.activeElement!.tagName);
const paused = (page: Page) => hooks(page, (h) => h.match()?.paused);

test.describe('manette', () => {
  test.beforeEach(async ({ page }) => {
    await brancher(page);
    await page.goto('/');
    await waitScreen(page, 'title');
    await page.evaluate(() => window.dispatchEvent(new Event('gamepadconnected')));
  });

  test('menus à la croix : A valide, B revient sur le bouton d’où l’on venait', async ({ page }) => {
    const errors = watchErrors(page);
    // Premier appui : le focus arrive sur l'action principale, visible.
    await appui(page, BAS);
    expect(await focused(page)).toBe('play');
    expect(await page.evaluate(() => document.activeElement!.matches(':focus-visible'))).toBe(true);
    await appui(page, BAS);
    expect(await focused(page)).toBe('new-career');
    await appui(page, BAS);
    expect(await focused(page)).toBe('friendly');
    await appui(page, A);
    await waitScreen(page, 'friendly');
    expect(await focused(page)).toBe('friendly-go');
    await appui(page, B);
    await waitScreen(page, 'title');
    expect(await focused(page)).toBe('friendly');
    // Au titre, B ne fait rien (on ne quitte pas la page).
    await appui(page, B);
    expect(await page.evaluate(() => document.body.dataset.screen)).toBe('title');
    expect(errors).toEqual([]);
  });

  test('Start met le match en pause, B ou A sur REPRENDRE reprennent ; A tenu pour reprendre', async ({ page }) => {
    const errors = watchErrors(page);
    // JOUER, CARRIÈRE, puis MATCH RAPIDE (JOUER est l'action principale depuis la 1.3.0).
    await appui(page, BAS);
    await appui(page, BAS);
    await appui(page, BAS);
    await appui(page, A);
    await waitScreen(page, 'friendly');
    await appui(page, A);
    await waitScreen(page, 'match');
    // Le README et l'aide l'annonçaient, mais Start ne faisait rien.
    await appui(page, START);
    await expect.poll(() => paused(page)).toBe(true);
    await expect(page.getByRole('dialog', { name: 'PAUSE' })).toBeVisible();
    expect(await focused(page)).toBe('resume');
    await appui(page, BAS);
    expect(await focused(page)).toBe('sim-rest');
    await appui(page, HAUT);
    await appui(page, B);
    await expect.poll(() => paused(page)).toBe(false);
    await appui(page, START);
    await expect.poll(() => paused(page)).toBe(true);
    // A enfoncé pour valider REPRENDRE et gardé enfoncé (la passe qu'il ne déclenche pas est vérifiée dans tests/menu-nav.test.ts).
    await page.evaluate(() => ((window as unknown as { __pad: { buttons: { pressed: boolean }[] } }).__pad.buttons[0]!.pressed = true));
    await expect.poll(() => paused(page)).toBe(false);
    await page.waitForTimeout(300);
    await page.evaluate(() => ((window as unknown as { __pad: { buttons: { pressed: boolean }[] } }).__pad.buttons[0]!.pressed = false));
    // En plein match, B est le tir : il ne ramène pas aux menus.
    await appui(page, B);
    expect(await page.evaluate(() => document.body.dataset.screen)).toBe('match');
    expect(await paused(page)).toBe(false);
    await hooks(page, (h) => h.simulateRest());
    await waitScreen(page, 'result');
    expect(await focused(page)).toBe('f-go');
    await appui(page, B);
    await waitScreen(page, 'title');
    expect(errors).toEqual([]);
  });

  test('options : la croix règle le volume et change un réglage', async ({ page }) => {
    await appui(page, BAS);
    await appui(page, BAS);
    await appui(page, BAS);
    await appui(page, BAS);
    expect(await focused(page)).toBe('options');
    await appui(page, A);
    await waitScreen(page, 'options');
    await appui(page, BAS);
    expect(await page.evaluate(() => (document.activeElement as HTMLElement).dataset.key)).toBe('master');
    const avant = await page.evaluate(() => (document.activeElement as HTMLInputElement).value);
    await appui(page, DROITE);
    await appui(page, DROITE);
    const apres = await page.evaluate(() => (document.activeElement as HTMLInputElement).value);
    expect(Number(apres)).toBeGreaterThan(Number(avant));
    // Durée des matchs : trois curseurs plus bas, puis A ; le focus reste sur le bouton choisi.
    for (let i = 0; i < 3; i++) await appui(page, BAS);
    expect(await page.evaluate(() => (document.activeElement as HTMLElement).dataset.key)).toBe('matchLength');
    await appui(page, A);
    const choix = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      return { key: el.dataset.key, on: el.classList.contains('on') };
    });
    expect(choix).toEqual({ key: 'matchLength', on: true });
    await appui(page, B);
    await waitScreen(page, 'title');
    expect(await focused(page)).toBe('options');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('kevstade.settings') ?? '{}').master)).toBe(Number(apres));
  });

  test('carrière entière au pad : emplacement, club, bureau, onglets, retour au menu', async ({ page }) => {
    const errors = watchErrors(page);
    // JOUER (action principale), puis CARRIÈRE juste en dessous.
    await appui(page, BAS);
    await appui(page, BAS);
    await appui(page, A);
    await waitScreen(page, 'slots');
    expect(await focused(page)).toBe('slot-new-0');
    await appui(page, A);
    await waitScreen(page, 'new-career');
    expect(await focused(page)).toBe('start-career');
    await appui(page, A);
    await waitScreen(page, 'hub');
    expect(await focused(page)).toBe('play-match');
    // Monter jusqu'aux onglets, aller tout à gauche (Accueil), puis un cran à droite : Effectif.
    for (let i = 0; i < 6 && !(await focused(page)).startsWith('tab-'); i++) await appui(page, HAUT);
    for (let i = 0; i < 9 && (await focused(page)) !== 'tab-accueil'; i++) await appui(page, GAUCHE);
    expect(await focused(page)).toBe('tab-accueil');
    await appui(page, DROITE);
    await appui(page, A);
    await expect(tid(page, 'tab-effectif')).toHaveClass(/on/);
    expect(await focused(page)).toBe('tab-effectif');
    // B : d'abord l'accueil du bureau, puis le menu (carrière sauvegardée).
    await appui(page, B);
    await expect(tid(page, 'tab-accueil')).toHaveClass(/on/);
    await appui(page, B);
    await waitScreen(page, 'title');
    await expect(tid(page, 'continue')).toBeVisible();
    expect(errors).toEqual([]);
  });
});
