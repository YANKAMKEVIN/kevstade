import { expect, test, type Page } from '@playwright/test';
import { hooks, newCareer, screenOf, tid, waitScreen, watchErrors } from './helpers';

const TABS: [string, string | null][] = [
  ['effectif', 'squad'],
  ['tactique', 'lineup'],
  ['mercato', 'market'],
  ['classement', 'standings'],
  ['coupes', null],
  ['club', null],
  ['palmares', null],
  ['messages', null],
  ['accueil', null],
];

/** Avance jusqu'au prochain match du club (les tours sans nous sont simulés). */
async function toNextUserMatch(page: Page): Promise<void> {
  for (let i = 0; i < 6; i++) {
    if (await tid(page, 'play-match').count()) return;
    await tid(page, 'advance').click();
  }
  await expect(tid(page, 'play-match')).toBeVisible();
}

test.describe('traversée des écrans', () => {
  test('titre → aide → options → emplacements → nouvelle carrière → hub (tous les onglets) → menu', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');
    await waitScreen(page, 'title');

    await tid(page, 'help').click();
    await expect(page.locator('[data-act=title]')).toBeVisible();
    await page.locator('[data-act=title]').click();
    await waitScreen(page, 'title');

    await tid(page, 'options').click();
    await waitScreen(page, 'options');
    await page.locator('[data-key=matchLength][data-val=court]').click();
    await tid(page, 'options-back').click();
    await waitScreen(page, 'title');

    await newCareer(page);
    for (const [tab, content] of TABS) {
      await tid(page, `tab-${tab}`).click();
      expect(await screenOf(page)).toBe('hub');
      if (content) await expect(tid(page, content)).toBeVisible();
    }
    await expect(tid(page, 'balance')).toBeVisible();

    await tid(page, 'quit').click();
    await waitScreen(page, 'title');
    await expect(tid(page, 'continue')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('match de carrière : présentation, coup d’envoi, pause, reprise, fin simulée, résultat', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');
    await waitScreen(page, 'title');
    await newCareer(page);
    await toNextUserMatch(page);

    await tid(page, 'play-match').click();
    await waitScreen(page, 'intro');
    await tid(page, 'kickoff').click();
    await waitScreen(page, 'match');
    await expect(tid(page, 'hud')).toBeVisible();
    await expect(page.locator('#game')).toBeVisible();

    await page.keyboard.down('KeyD');
    await page.waitForTimeout(800);
    await page.keyboard.up('KeyD');
    await expect.poll(() => hooks(page, (h) => h.match()?.phase)).not.toBe('kickoff');

    await tid(page, 'pause').click();
    await expect(tid(page, 'resume')).toBeVisible();
    expect(await hooks(page, (h) => h.match()?.paused)).toBe(true);
    await tid(page, 'resume').click();
    await expect(tid(page, 'resume')).toHaveCount(0);
    expect(await hooks(page, (h) => h.match()?.paused)).toBe(false);

    await page.keyboard.press('Escape');
    await expect(tid(page, 'sim-rest')).toBeVisible();
    await tid(page, 'sim-rest').click();
    await waitScreen(page, 'result');
    await expect(tid(page, 'score')).toHaveText(/\d+\s*-\s*\d+/);
    await tid(page, 'continue-result').click();
    await waitScreen(page, 'hub');
    expect(errors).toEqual([]);
  });

  test('un onglet caché met le match en pause automatiquement et sauvegarde', async ({ page }) => {
    await page.goto('/');
    await waitScreen(page, 'title');
    await newCareer(page);
    await toNextUserMatch(page);
    await tid(page, 'play-match').click();
    await tid(page, 'kickoff').click();
    await waitScreen(page, 'match');
    expect(await hooks(page, (h) => h.match()?.paused)).toBe(false);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(await hooks(page, (h) => h.match()?.paused)).toBe(true);
    await expect(tid(page, 'resume')).toBeVisible();
    // La pause fige le chronomètre.
    const clock = await page.evaluate(() => (window as unknown as { __kevstade: { match: () => { clock: number } } }).__kevstade.match().clock);
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => (window as unknown as { __kevstade: { match: () => { clock: number } } }).__kevstade.match().clock)).toBe(clock);
    expect(await hooks(page, (h) => h.storageKeys().includes('kevstade.slot0'))).toBe(true);
  });

  test('simuler un match depuis le hub puis reprendre après rechargement', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');
    await waitScreen(page, 'title');
    await newCareer(page);
    await toNextUserMatch(page);
    await tid(page, 'sim-match').click();
    await waitScreen(page, 'result');
    await tid(page, 'continue-result').click();
    await waitScreen(page, 'hub');
    const before = await hooks(page, (h) => h.career()?.clubId);
    await page.reload();
    await waitScreen(page, 'title');
    await tid(page, 'continue').click();
    await waitScreen(page, 'hub');
    expect(await hooks(page, (h) => h.career()?.clubId)).toBe(before);
    expect(errors).toEqual([]);
  });

  test('match rapide : choix des équipes puis match IA contre IA jusqu’au résultat', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');
    await waitScreen(page, 'title');
    await tid(page, 'friendly').click();
    await waitScreen(page, 'friendly');
    await tid(page, 'friendly-go').click();
    await waitScreen(page, 'match');
    await hooks(page, (h) => h.setAuto(true, 40));
    await waitScreen(page, 'result', 60_000);
    await tid(page, 'to-title').click();
    await waitScreen(page, 'title');
    expect(errors).toEqual([]);
  });
});
