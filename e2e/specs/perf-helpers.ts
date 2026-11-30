import { expect, type Page, type TestInfo } from '@playwright/test';
import { hooks, tid, waitScreen } from './helpers';

/** Mesures exposées par window.__kevstade.perf() pendant un match. */
export type Perf = { frames: number; mean: number; p50: number; p95: number; max: number; degraded: boolean; dpr: number };
type PerfHooks = { perf: () => Perf | null; resetPerf: () => void };

const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
/**
 * Chromium lancé avec un grand espace « jeune » (64 Mo) : aucun ramassage mineur ne tombe dans
 * une fenêtre de mesure d'une seconde, la hausse du tas est donc exactement ce qui a été alloué.
 */
export const PERF_LAUNCH = { launchOptions: { executablePath: env.PW_CHROMIUM || undefined, args: ['--js-flags=--max-semi-space-size=64 --min-semi-space-size=64'] } };

export const perf = (page: Page): Promise<Perf> => page.evaluate(() => (window.__kevstade as PerfHooks).perf()!);

/** Lance un match rapide que l'IA joue des deux côtés, à vitesse réelle (rendu à chaque image). */
export async function startAutoMatch(page: Page): Promise<void> {
  await page.goto('/');
  await waitScreen(page, 'title');
  await tid(page, 'friendly').click();
  await waitScreen(page, 'friendly');
  await tid(page, 'friendly-go').click();
  await waitScreen(page, 'match');
  await hooks(page, (h) => h.setAuto(true, 1));
}

export interface MatchProfile {
  /** Statistiques du coût par image sur toute la mesure. */
  cost: Perf;
  /** Images affichées par seconde (fréquence réelle de la boucle). */
  fps: number;
  /** Octets JavaScript alloués par image : médiane des fenêtres sans ramassage. */
  bytesPerFrame: number;
  windows: number[];
}

/**
 * Profil d'un match en cours : coût par image mesuré dans le jeu, et allocations mesurées par
 * le tas de V8 (protocole DevTools). Le ramasse-miettes est forcé avant chaque fenêtre d'une
 * seconde ; une fenêtre où le tas baisse (ramassage spontané) est écartée.
 */
export async function profileMatch(page: Page, seconds = 6): Promise<MatchProfile> {
  const cdp = await page.context().newCDPSession(page);
  const heap = async (): Promise<number> => ((await cdp.send('Runtime.getHeapUsage')) as { usedSize: number }).usedSize;
  await page.waitForTimeout(1500); // chauffe : décors pré-rendus, compilation JIT
  await page.evaluate(() => (window.__kevstade as PerfHooks).resetPerf());
  const start = Date.now();
  const windows: number[] = [];
  for (let k = 0; k < seconds; k++) {
    await cdp.send('HeapProfiler.collectGarbage');
    const f0 = (await perf(page)).frames;
    const h0 = await heap();
    await page.waitForTimeout(1000);
    const h1 = await heap();
    const f1 = (await perf(page)).frames;
    if (h1 >= h0 && f1 - f0 >= 10) windows.push((h1 - h0) / (f1 - f0));
  }
  const cost = await perf(page);
  const fps = cost.frames / ((Date.now() - start) / 1000);
  const sorted = [...windows].sort((a, b) => a - b);
  await cdp.detach();
  return { cost, fps, bytesPerFrame: sorted[Math.floor(sorted.length / 2)] ?? Number.NaN, windows };
}

/** Écrit le profil dans la sortie et dans les annotations du rapport. */
export function report(info: TestInfo, label: string, p: MatchProfile): void {
  const r = (n: number, d = 2) => n.toFixed(d);
  const line = `${label} : ${r(p.fps, 1)} img/s, coût par image moyen ${r(p.cost.mean)} ms, médian ${r(p.cost.p50)} ms, 95e centile ${r(p.cost.p95)} ms, max ${r(p.cost.max, 1)} ms ; ${Math.round(p.bytesPerFrame)} o alloués/image (fenêtres : ${p.windows.map(Math.round).join(', ')}) ; ratio de pixels ${r(p.cost.dpr, 2)}${p.cost.degraded ? ', qualité réduite' : ''}`;
  console.log(line);
  info.annotations.push({ type: 'perf', description: line });
  expect(p.windows.length, 'trop de fenêtres perturbées par le ramasse-miettes').toBeGreaterThanOrEqual(3);
}
