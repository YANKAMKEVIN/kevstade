/**
 * Parcours complet dans le vrai navigateur : le bot crée une carrière, visite tous les onglets,
 * recrute, joue des matchs (IA aux commandes, temps accéléré), simule le reste de la saison,
 * passe le bilan, vérifie la sauvegarde après rechargement, puis teste le tactile sur téléphone.
 * Usage : npm run build && npm run e2e   (BASE_URL pour viser un autre serveur)
 */
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const OUT = 'e2e/out';
mkdirSync(OUT, { recursive: true });
const PORT = Number(process.env.E2E_PORT ?? 4179);
const BASE = process.env.BASE_URL ?? `http://localhost:${PORT}/`;
let server = null;

const log = (...a) => console.log('[e2e]', ...a);
function fail(msg) {
  throw new Error(msg);
}

async function startServer() {
  if (process.env.BASE_URL) return;
  // Lancé directement avec node (et non via npx) pour que kill() arrête bien le serveur.
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(BASE)).ok) return;
    } catch {
      /* attente */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  fail('serveur de prévisualisation injoignable');
}

const errors = [];
function watch(page) {
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
}
const screen = (page) => page.evaluate(() => document.body.dataset.screen);
async function waitScreen(page, name, timeout = 60000) {
  await page.waitForFunction((n) => document.body.dataset.screen === n, name, { timeout });
}
const click = (page, id) => page.locator(`[data-testid=${id}]`).first().click();
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` });

async function playLive(page, label, mode) {
  await click(page, 'play-match');
  await waitScreen(page, 'intro');
  await click(page, 'kickoff');
  await waitScreen(page, 'match');
  await page.waitForSelector('[data-testid=hud]');
  // Quelques secondes aux commandes : on pousse le stick et on frappe.
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(1200);
  await page.keyboard.down('KeyK');
  await page.waitForTimeout(400);
  await page.keyboard.up('KeyK');
  await page.keyboard.up('KeyD');
  const m = await page.evaluate(() => window.__kevstade.match());
  if (!m || m.phase === 'kickoff') fail(`${label} : le match n'a pas démarré`);
  if (mode === 'pause') {
    await click(page, 'pause');
    await page.waitForSelector('[data-testid=resume]');
    await shot(page, '04_pause');
    await click(page, 'sim-rest');
  } else {
    await page.evaluate(() => window.__kevstade.setAuto(true, 20));
    await page.waitForTimeout(1500);
    await shot(page, `03_match_${label}`);
  }
  await waitScreen(page, 'result', 120000);
  const score = await page.locator('[data-testid=score]').textContent();
  log(`${label} : ${score}`);
  await shot(page, `05_resultat_${label}`);
  await click(page, 'continue-result');
  await waitScreen(page, 'hub');
}

async function main() {
  await startServer();
  const launch = process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {};
  const browser = await chromium.launch(launch);
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    watch(page);
    await page.goto(BASE);
    await waitScreen(page, 'title');
    await shot(page, '01_titre');

    // Options : matchs courts pour accélérer le parcours.
    await click(page, 'options');
    await page.locator('[data-key=matchLength][data-val=court]').click();
    await click(page, 'options-back');
    await waitScreen(page, 'title');

    // Nouvelle carrière.
    await click(page, 'new-career');
    await click(page, 'slot-new-0');
    await waitScreen(page, 'new-career');
    await page.fill('[data-testid=manager-name]', 'Bot');
    await click(page, 'club-red-lions-cite-haute');
    await click(page, 'start-career');
    await waitScreen(page, 'hub');
    await shot(page, '02_hub');
    const club = await page.evaluate(() => window.__kevstade.career().clubId);
    if (club !== 'red-lions-cite-haute') fail(`mauvais club : ${club}`);

    // Tous les onglets s'affichent.
    for (const t of ['effectif', 'tactique', 'mercato', 'classement', 'coupes', 'club', 'palmares', 'messages', 'accueil']) {
      await click(page, `tab-${t}`);
      await page.waitForTimeout(80);
      if ((await screen(page)) !== 'hub') fail(`onglet ${t} : écran inattendu`);
    }
    // Tactique : changer de formation.
    await click(page, 'tab-tactique');
    await page.locator('[data-act=formation][data-f="1-2-1"]').click();
    const formation = await page.evaluate(() => window.__kevstade.career().clubs[window.__kevstade.career().clubId].formation);
    if (formation !== '1-2-1') fail('changement de formation non pris en compte');
    // Mercato : recruter le premier joueur abordable.
    await click(page, 'tab-mercato');
    const before = await page.evaluate(() => window.__kevstade.career().clubs[window.__kevstade.career().clubId].squad.length);
    const buy = page.locator('[data-act=buy]:not([disabled])').first();
    if (await buy.count()) {
      await buy.click();
      const after = await page.evaluate(() => window.__kevstade.career().clubs[window.__kevstade.career().clubId].squad.length);
      if (after !== before + 1) fail('le recrutement a échoué');
      log('recrue signée');
    }
    await shot(page, '02b_mercato');
    await click(page, 'tab-accueil');

    // Saison : deux matchs joués en direct, un abrégé via la pause, le reste simulé.
    let live = 0;
    let guard = 0;
    while (guard++ < 40) {
      const st = await page.evaluate(() => ({ over: window.__kevstade.career().seasonOver, f: !!window.__kevstade.userFixture() }));
      if (st.over) break;
      if (st.f && live < 3) {
        await playLive(page, `m${live + 1}`, live === 2 ? 'pause' : 'auto');
        live++;
      } else if (st.f) {
        await click(page, 'sim-match');
        await waitScreen(page, 'result');
        await click(page, 'continue-result');
        await waitScreen(page, 'hub');
      } else {
        await click(page, 'advance');
        await page.waitForTimeout(50);
      }
    }
    const c1 = await page.evaluate(() => window.__kevstade.career());
    if (!c1.seasonOver) fail('la saison ne s\'est pas terminée');
    if (c1.totals.played < 14) fail(`trop peu de matchs joués : ${c1.totals.played}`);
    log(`saison 1 terminée : ${c1.totals.won}V ${c1.totals.drawn}N ${c1.totals.lost}D`);
    await click(page, 'season-end');
    await waitScreen(page, 'season-end');
    await shot(page, '06_bilan');
    await click(page, 'next-season');
    await waitScreen(page, 'hub');
    const season = await page.evaluate(() => window.__kevstade.career().season);
    if (season !== 2) fail(`saison attendue 2, obtenue ${season}`);

    // Rechargement : la sauvegarde doit être intacte.
    await page.reload();
    await waitScreen(page, 'title');
    await click(page, 'continue');
    await waitScreen(page, 'hub');
    const reloaded = await page.evaluate(() => ({ s: window.__kevstade.career().season, c: window.__kevstade.career().clubId }));
    if (reloaded.s !== 2 || reloaded.c !== 'red-lions-cite-haute') fail('sauvegarde perdue au rechargement');
    log('sauvegarde relue après rechargement');
    await click(page, 'tab-palmares');
    await shot(page, '07_palmares');
    await page.close();

    // Téléphone en paysage : commandes tactiles en match rapide.
    const ctx = await browser.newContext({ ...devices['iPhone 13 landscape'] });
    const phone = await ctx.newPage();
    watch(phone);
    await phone.goto(BASE);
    await waitScreen(phone, 'title');
    await shot(phone, '08_mobile_titre');
    await click(phone, 'friendly');
    await waitScreen(phone, 'friendly');
    await click(phone, 'friendly-go');
    await waitScreen(phone, 'match');
    await phone.waitForSelector('[data-testid=touch]');
    const tir = phone.locator('.tb--tir');
    const box = await tir.boundingBox();
    if (!box) fail('bouton TIR absent');
    const zone = await phone.locator('.touch__stick-zone').boundingBox();
    await phone.touchscreen.tap(zone.x + 60, zone.y + zone.height - 60);
    await phone.waitForTimeout(1500);
    await tir.dispatchEvent('pointerdown', { pointerId: 3 });
    await phone.waitForTimeout(300);
    await tir.dispatchEvent('pointerup', { pointerId: 3 });
    await phone.waitForTimeout(800);
    await phone.screenshot({ path: `${OUT}/09_mobile_match.png` });
    await phone.evaluate(() => window.__kevstade.simulateRest());
    await waitScreen(phone, 'result');
    await click(phone, 'to-title');
    await waitScreen(phone, 'title');
    await ctx.close();

    const real = errors.filter((e) => !/favicon/i.test(e));
    if (real.length) fail(`erreurs dans la console :\n${real.join('\n')}`);
    log('parcours complet OK');
  } finally {
    await browser.close();
    server?.kill();
  }
}

main().catch((e) => {
  console.error('[e2e] ÉCHEC :', e.message);
  server?.kill();
  process.exit(1);
});
