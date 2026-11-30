import { expect, test } from '@playwright/test';
import { watchErrors } from './helpers';
import { PERF_LAUNCH, profileMatch, report, startAutoMatch } from './perf-helpers';

test.use(PERF_LAUNCH);

/**
 * Performance du rendu sur ordinateur : un match joué par l'IA des deux côtés, à vitesse réelle.
 * Seuils larges (plusieurs fois la mesure locale) : ils attrapent une régression grossière
 * (allocation par joueur et par image, décor redessiné à chaque image), pas le bruit de la CI.
 */
test('match sur ordinateur : coût par image et allocations bornés', async ({ page }, info) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  await startAutoMatch(page);
  const p = await profileMatch(page);
  report(info, 'bureau', p);
  expect(p.cost.frames).toBeGreaterThan(150);
  expect(p.cost.p95).toBeLessThan(BUREAU.p95);
  expect(p.cost.mean).toBeLessThan(BUREAU.mean);
  expect(p.bytesPerFrame).toBeLessThan(BUREAU.bytes);
  expect(errors).toEqual([]);
});

/**
 * Mesure locale : 60 img/s, coût moyen ~0,7 ms, 95e centile ~2 ms, ~40 Ko alloués par image
 * (58 Ko avant la passe 3 : buts, ciel, halos et joueurs dessinés sans objets temporaires).
 * L'essentiel du reste vient des nombres à virgule passés au canvas, que V8 « emballe ».
 */
const BUREAU = { mean: 6, p95: 12, bytes: 150_000 };
