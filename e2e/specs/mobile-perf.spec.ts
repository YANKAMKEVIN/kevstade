import { expect, test } from '@playwright/test';
import { watchErrors } from './helpers';
import { PERF_LAUNCH, profileMatch, report, startAutoMatch } from './perf-helpers';

test.use(PERF_LAUNCH);

/**
 * Performance sur téléphone simulé : iPhone 13 en paysage (ratio de pixels 3, plafonné à 2) et
 * processeur ralenti quatre fois par le protocole DevTools, pour approcher un téléphone d'entrée
 * de gamme. Seuils larges : on vérifie que le match reste fluide, pas une valeur au dixième.
 */
test('match sur téléphone lent (processeur ralenti ×4) : fluide et sans allocation excessive', async ({ page }, info) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await startAutoMatch(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const p = await profileMatch(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  report(info, 'téléphone ×4', p);
  expect(p.cost.dpr).toBeLessThanOrEqual(2.01);
  expect(p.cost.frames).toBeGreaterThan(100);
  expect(p.fps).toBeGreaterThan(MOBILE.fps);
  expect(p.cost.p95).toBeLessThan(MOBILE.p95);
  expect(p.cost.mean).toBeLessThan(MOBILE.mean);
  expect(p.bytesPerFrame).toBeLessThan(MOBILE.bytes);
  expect(errors).toEqual([]);
});

/**
 * Mesure locale (processeur ralenti ×4) : ~50 img/s, coût moyen ~3 ms, 95e centile ~6 ms,
 * ~40 Ko alloués par image (60 Ko avant la passe 3). Seuils : 20 img/s, 12 ms, 25 ms, 150 Ko.
 */
const MOBILE = { fps: 20, mean: 12, p95: 25, bytes: 150_000 };
