import { expect, type Page } from '@playwright/test';

/** Collecte les erreurs de page et de console pour les vérifier en fin de test. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/favicon/i.test(m.text()) && !/favicon/i.test(m.location().url)) errors.push(m.text());
  });
  return errors;
}

export const screenOf = (page: Page): Promise<string | undefined> => page.evaluate(() => document.body.dataset.screen);

export async function waitScreen(page: Page, name: string, timeout = 30_000): Promise<void> {
  await page.waitForFunction((n) => document.body.dataset.screen === n, name, { timeout });
}

export const tid = (page: Page, id: string) => page.locator(`[data-testid="${id}"]`).first();

/** Accroches de test exposées par le jeu (window.__kevstade). */
export type Hooks = {
  career: () => { clubId: string; season: number; seasonOver: boolean; clubs: Record<string, { squad: string[]; formation: string }> } | null;
  match: () => { phase: string; paused: boolean; score: [number, number] } | null;
  setAuto: (on: boolean, speed?: number) => void;
  simulateRest: () => void;
  storageKeys: () => string[];
};

export function hooks<T>(page: Page, fn: (h: Hooks) => T): Promise<T> {
  return page.evaluate(`(${fn.toString()})(window.__kevstade)`) as Promise<T>;
}

/** Crée une carrière dans l'emplacement 1 avec le premier club de D4 proposé. */
export async function newCareer(page: Page): Promise<void> {
  await tid(page, 'new-career').click();
  await tid(page, 'slot-new-0').click();
  await waitScreen(page, 'new-career');
  await page.fill('[data-testid=manager-name]', 'Bot');
  await tid(page, 'start-career').click();
  await waitScreen(page, 'hub');
  expect(await hooks(page, (h) => h.career()?.season)).toBe(1);
}
