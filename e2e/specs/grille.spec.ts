// Grille tirée du top 10 mobile, mesurée sur un téléphone debout (Pixel 7, 412 × 915) : un seul gros
// bouton sous le pouce, un toucher avant de jouer, main fantôme jusqu'au premier geste (fait en
// moins de 10 s), textes lisibles, cibles de 44 px, fin de match en file avec la suite en dernier.
import { devices, expect, test, type BrowserContextOptions, type CDPSession, type Page } from '@playwright/test';
import { hooks, tid, waitScreen, watchErrors } from './helpers';

const strip = ({ defaultBrowserType: _, ...d }: (typeof devices)[string]): BrowserContextOptions => d;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Attend la fin des animations d'entrée (écrans, éléments en file) ; les boucles infinies (main) continuent. */
async function settle(page: Page): Promise<void> {
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity),
  );
}

/** Toucher maintenu 150 ms (un toucher trop bref tomberait entre deux images du match), éventuellement glissé. */
async function touch(cdp: CDPSession, x: number, y: number, dx = 0, dy = 0): Promise<void> {
  const at = (px: number, py: number) => [{ x: Math.round(px), y: Math.round(py), id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(x, y) });
  for (let k = 1; k <= 5 && (dx || dy); k++) {
    await sleep(30);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(x + (dx * k) / 5, y + (dy * k) / 5) });
  }
  await sleep(150);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

/** Textes visibles de l'écran dont le contraste, alpha composé sur le bleu nuit de la couverture, reste sous 4,5:1. */
const lowContrast = (page: Page) =>
  page.evaluate(() => {
    const rgba = (s: string) => {
      const m = (s.match(/[\d.]+/g) ?? []).map(Number);
      return [m[0] ?? 0, m[1] ?? 0, m[2] ?? 0, m[3] ?? 1];
    };
    const lum = (c: number[]) => {
      const f = (v: number) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(c[0]!) + 0.7152 * f(c[1]!) + 0.0722 * f(c[2]!);
    };
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('#ui *')) {
      if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || getComputedStyle(el).visibility === 'hidden') continue;
      const layers: number[][] = [];
      let op = 1;
      for (let e: HTMLElement | null = el; e; e = e.parentElement) {
        const c = getComputedStyle(e);
        op *= Number(c.opacity);
        const b = rgba(c.backgroundColor);
        if (b[3]! > 0) layers.push(b);
      }
      let bg = [15, 43, 91];
      for (const l of layers.reverse()) bg = bg.map((v, i) => v * (1 - l[3]!) + l[i]! * l[3]!);
      const fg0 = rgba(getComputedStyle(el).color);
      const a = fg0[3]! * op;
      const fg = fg0.slice(0, 3).map((v, i) => v * a + bg[i]! * (1 - a));
      const [hi, lo] = [lum(fg), lum(bg)].sort((x, y) => y - x);
      const k = (hi! + 0.05) / (lo! + 0.05);
      if (k < 4.5) out.push(`${el.textContent!.trim().slice(0, 30)} (${k.toFixed(2)}:1)`);
    }
    return out;
  });

/** Boutons visibles de moins de 44 px de côté. */
const smallTargets = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('#ui button, #ui [data-act]')]
      .map((b) => [b.textContent!.trim() || b.dataset.act || '', b.getBoundingClientRect()] as const)
      .filter(([, r]) => r.width && Math.min(r.width, r.height) < 43.5)
      .map(([t, r]) => `${t.slice(0, 20)} ${Math.round(r.width)}×${Math.round(r.height)}`),
  );

test('grille : un bouton sous le pouce, premier geste guidé en moins de 10 s, fin de match en file', async ({ browser }) => {
  test.setTimeout(90_000);
  const ctx = await browser.newContext({ ...strip(devices['Pixel 7']), reducedMotion: 'no-preference' });
  const page = await ctx.newPage();
  const errors = watchErrors(page);
  const cdp = await ctx.newCDPSession(page);
  const t0 = Date.now();
  await page.goto('/');
  await waitScreen(page, 'title');
  await settle(page);
  const { width: w, height: h } = page.viewportSize()!;

  // Accueil : un seul gros bouton d'action, au moins 240 × 52, centré entre 72 et 79 % de la hauteur.
  await expect(page.locator('#ui .btn--big')).toHaveCount(1);
  const play = tid(page, 'play');
  const box = (await play.boundingBox())!;
  const centre = (box.y + box.height / 2) / h;
  expect(box.width, 'largeur de la pochette COUP D’ENVOI').toBeGreaterThanOrEqual(240);
  expect(box.height, 'hauteur de la pochette COUP D’ENVOI').toBeGreaterThanOrEqual(52);
  expect(centre, `centre du bouton à ${(centre * 100).toFixed(1)} %`).toBeGreaterThanOrEqual(0.72);
  expect(centre).toBeLessThanOrEqual(0.79);
  // Une seule couleur d'action : la pochette jaune ; tout le reste est en vignettes de papier clair.
  const fills = await page.locator('#ui .title__more .btn').evaluateAll((els) => els.map((e) => getComputedStyle(e).backgroundColor));
  expect(fills.length).toBe(4);
  const action = await play.evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(action).toBe('rgb(247, 212, 23)');
  for (const f of fills) expect(f).toBe('rgb(238, 242, 250)');
  // Le verbe de l'album, sur la pochette crantée (clip-path), et le reflet qui passe dessus au repos.
  await expect(play).toHaveText("COUP D'ENVOI");
  expect(await play.evaluate((e) => getComputedStyle(e).clipPath)).toContain('polygon');
  expect(await play.evaluate((e) => getComputedStyle(e, '::before').animationName)).toBe('reflet');
  // Titre en Bangers, texte courant en Rubik, toutes deux chargées depuis l'appli.
  expect(await page.locator('.title__logo .name').evaluate((e) => getComputedStyle(e).fontFamily)).toContain('Bangers');
  expect(await page.evaluate(() => document.fonts.ready.then(() => document.fonts.check('40px Bangers') && document.fonts.check('500 16px Rubik')))).toBe(true);
  expect(await lowContrast(page), 'textes de l’accueil').toEqual([]);
  expect(await smallTargets(page), 'cibles de l’accueil').toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);

  // Un seul toucher avant de jouer : COUP D'ENVOI lance directement le premier match.
  let taps = 0;
  await play.tap();
  taps++;
  await waitScreen(page, 'match');
  expect(taps, 'touchers entre l’accueil et le match').toBeLessThanOrEqual(2);

  // Le joueur tourne son téléphone : la main fantôme désigne la cible, le reste s'assombrit.
  await page.setViewportSize({ width: h, height: w });
  const guide = tid(page, 'guide');
  await expect(guide).toBeVisible();
  await settle(page);
  expect(await guide.evaluate((e) => getComputedStyle(e).pointerEvents)).toBe('none');
  expect(await page.locator('#game').evaluate((e) => getComputedStyle(e).filter)).toContain('brightness');
  const target = (await guide.getAttribute('data-target')) as 'stick' | 'passe';
  expect(['stick', 'passe']).toContain(target);
  const lit = page.locator('.guide-target');
  await expect(lit).toHaveCount(1);
  const tb = (await lit.boundingBox())!;
  const hand = (await page.locator('.guide__hand').boundingBox())!;
  const cx = tb.x + tb.width / 2;
  const cy = tb.y + tb.height / 2;
  expect(Math.abs(hand.x + hand.width / 2 - cx), 'main posée sur la cible').toBeLessThan(tb.width);
  expect(Math.abs(hand.y - cy), 'main posée sur la cible').toBeLessThan(tb.height);
  expect(await lowContrast(page), 'bulle de la main lisible').toEqual([]);

  // Le toucher passe « à travers » la main et atteint la cible.
  const under = await page.evaluate(([x, y]) => {
    const el = document.elementFromPoint(x!, y!);
    return { inGuide: !!el?.closest('.guide'), onTarget: !!el?.closest('.guide-target') };
  }, [cx, cy]);
  expect(under).toEqual({ inGuide: false, onTarget: true });
  if (target === 'passe') await touch(cdp, cx, cy);
  else await touch(cdp, cx, cy, 70, -30);
  await expect(guide).toHaveCount(0);
  const elapsed = Date.now() - t0;
  expect(elapsed, `premier geste en ${(elapsed / 1000).toFixed(1)} s`).toBeLessThan(10_000);
  expect(await page.locator('#game').evaluate((e) => getComputedStyle(e).filter)).toBe('none');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('kevstade.settings') ?? '{}').guideDone)).toBe(true);
  expect(await smallTargets(page), 'cibles du match').toEqual([]);

  // Fin de match : titre, score, phrase, puis la suite en dernier, 300 ms d'écart entre chaque.
  await hooks(page, (hk) => hk.simulateRest());
  await waitScreen(page, 'result');
  const delays = await page.locator('#ui .enfile').evaluateAll((els) => els.map((e) => parseFloat(getComputedStyle(e).animationDelay)));
  expect(delays.length).toBeGreaterThanOrEqual(5);
  const steps = [...new Set(delays)].sort((a, b) => a - b);
  for (let i = 1; i < steps.length; i++) expect(steps[i]! - steps[i - 1]!).toBeCloseTo(0.3, 5);
  const nextDelay = await tid(page, 'next-reward').evaluate((e) => parseFloat(getComputedStyle(e).animationDelay));
  expect(nextDelay, 'la suite arrive en dernier').toBe(Math.max(...delays));
  await settle(page);
  await expect(tid(page, 'verdict')).toBeVisible();
  expect((await tid(page, 'performance').textContent())!.length).toBeGreaterThan(15);
  expect(await lowContrast(page), 'textes de la fin de match').toEqual([]);
  expect(await smallTargets(page), 'cibles de la fin de match').toEqual([]);
  // Relance en un toucher.
  await page.locator('[data-act="f-go"]').tap();
  await waitScreen(page, 'match');
  // Le geste est appris : plus de main, ni dans ce match, ni après un rechargement.
  await sleep(400);
  await expect(tid(page, 'guide')).toHaveCount(0);
  await page.reload();
  await waitScreen(page, 'title');
  await tid(page, 'play').tap();
  await waitScreen(page, 'match');
  await sleep(400);
  await expect(tid(page, 'guide')).toHaveCount(0);
  expect(errors, 'aucune erreur dans la page').toEqual([]);
  await ctx.close();
});

test('grille : en mouvement réduit, la fin de match arrive d’un coup', async ({ browser }) => {
  const ctx = await browser.newContext({ ...strip(devices['Pixel 7']), reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto('/');
  await waitScreen(page, 'title');
  await tid(page, 'play').tap();
  await waitScreen(page, 'match');
  await hooks(page, (hk) => hk.simulateRest());
  await waitScreen(page, 'result');
  const names = await page.locator('#ui .enfile').evaluateAll((els) => els.map((e) => getComputedStyle(e).animationName));
  expect(names.length).toBeGreaterThan(0);
  for (const n of names) expect(n).toBe('none');
  // Le reflet des vignettes brillantes ne bouge plus non plus.
  expect(await page.locator('#ui .btn--big').first().evaluate((e) => getComputedStyle(e, '::before').animationName)).toBe('none');
  await ctx.close();
});
