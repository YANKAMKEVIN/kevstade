/**
 * Parcours complet de l'appli Android de Ligue Éclair (KEVSTADE) sur un vrai Android (émulateur de
 * la CI ou téléphone branché en USB) : installation, démarrage, polices embarquées, pont natif,
 * menus au doigt, nouvelle carrière, bureau du club, vrai match au doigt (stick tactile, bouton
 * Tir), bouton retour (menus, emplacements, bureau, présentation, pause, reprise, titre),
 * arrière-plan (match en pause, carrière sauvegardée), paysage, cadence d'images, puis sortie.
 *
 * Lancer : npm run mobile:test -- [chemin/vers/app.apk]
 * (APK de debug par défaut : il autorise l'inspection de la WebView par adb)
 */
import { spawn } from 'node:child_process';
import { createWriteStream, mkdirSync, readFileSync } from 'node:fs';
import { back, check, diag, finish, front, homeAndBack, inForeground, launch, measureFps, MIN_FPS, rotate, screenPoint, sh, shot, sleep, tapOn, until, VERSION } from './android-kit.mjs';

const APK = process.argv[2] || 'android/app/build/outputs/apk/debug/app-debug.apk';
const ecran = (page) => page.evaluate(() => document.body.dataset.screen);
const enPause = (page) => page.evaluate(() => !!document.querySelector('[data-testid=resume]'));
const match = (page) => page.evaluate(() => window.__kevstade.match());

/** Bouton retour, puis attente de l'écran attendu. */
async function retourVers(page, attendu, libelle, fn = null) {
  await back();
  const ok = fn ? await until(page, libelle, fn, 8000, attendu) : await until(page, libelle, (e) => document.body.dataset.screen === e, 8000, attendu);
  if (ok) check(true, libelle);
  else await diag(libelle);
}

/** Remet l'appli au premier plan et le match en marche (l'écran d'accueil d'Android repasse
 * parfois devant l'appli sur l'émulateur, ce qui met le match en pause). */
async function enJeu(page) {
  await front();
  if (!(await enPause(page))) return;
  await tapOn(page, '[data-testid=resume]');
  await page.waitForFunction(() => !document.querySelector('[data-testid=resume]'), null, { timeout: 5000 }).catch(() => {});
}

// Journal d'Android en continu dans un fichier : il reste lisible même si la WebView ou l'émulateur s'arrête net.
mkdirSync('e2e/out', { recursive: true });
const journal = createWriteStream('e2e/out/logcat-continu.txt');
const logcat = spawn('adb', ['logcat', '-v', 'time'], { stdio: ['ignore', 'pipe', 'ignore'] });
logcat.stdout.pipe(journal);
const finJournal = () => {
  logcat.kill();
  const lignes = readFileSync('e2e/out/logcat-continu.txt', 'utf8').split('\n');
  const utiles = lignes.filter((l) => /chromium|WebView|renderer|lowmem|lmkd|kill|crash|SIGSEGV|OOM|ActivityTaskManager|Capacitor|AndroidRuntime|DEBUG|libc/i.test(l));
  console.log(`      journal continu (${lignes.length} lignes), dernières lignes utiles :\n${utiles.slice(-60).map((l) => '      | ' + l.trim()).join('\n')}`);
};

let error = null;
try {
  const t0 = Date.now();
  const page = await launch(APK);
  await until(page, 'le jeu démarre', () => !!window.__kevstade && document.body.dataset.screen === 'title' && !!document.querySelector('[data-testid=new-career]'), 60000);
  check(true, `appli ouverte et écran titre affiché en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  // Charge les polices depuis les fichiers de l'appli (elles ne sont lues qu'à leur premier usage).
  await page.evaluate(() => Promise.all(['400 20px "Bebas Neue"', '600 20px Barlow', '800 20px "Barlow Condensed"'].map((f) => document.fonts.load(f))).then(() => document.fonts.ready)).catch(() => {});
  check(
    await page.evaluate(() => ['Bebas Neue', 'Barlow', 'Barlow Condensed'].every((n) => [...document.fonts].some((f) => f.family.replace(/"/g, '') === n && f.status === 'loaded'))),
    'polices embarquées chargées (hors ligne)',
  );
  check(await page.evaluate(() => window.Capacitor?.isNativePlatform() && document.documentElement.classList.contains('natif')), 'pont natif Capacitor actif');
  check((await sh('logcat -d -s Capacitor/Console:*')).includes(`KEVSTADE natif prêt v${VERSION}`), `plugin App branché (journal : « natif prêt v${VERSION} »)`);
  check(await page.evaluate(() => !navigator.serviceWorker?.controller), "pas de service worker dans l'appli (fichiers déjà embarqués)");
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'portrait : aucun débordement horizontal');
  await shot('1-titre');

  // Menus au doigt ; le bouton retour fait comme leur bouton « Retour ».
  await tapOn(page, '[data-testid=options]');
  await until(page, 'options au toucher', () => document.body.dataset.screen === 'options');
  await retourVers(page, 'title', 'retour depuis les options : titre');
  await tapOn(page, '[data-testid=help]');
  await until(page, 'aide au toucher', () => document.body.dataset.screen === 'help');
  await retourVers(page, 'title', "retour depuis l'aide : titre");

  // Nouvelle carrière : emplacements, choix du club ; le retour remonte d'un cran.
  await tapOn(page, '[data-testid=new-career]');
  await until(page, 'emplacements au toucher', () => document.body.dataset.screen === 'slots');
  await tapOn(page, '[data-testid=slot-new-0]');
  await until(page, 'choix du club', () => document.body.dataset.screen === 'new-career');
  await shot('2-club');
  await retourVers(page, 'slots', 'retour depuis le choix du club : emplacements');
  await retourVers(page, 'title', 'retour depuis les emplacements : titre');
  await tapOn(page, '[data-testid=new-career]');
  await until(page, 'emplacements', () => !!document.querySelector('[data-testid=slot-new-0]'));
  await tapOn(page, '[data-testid=slot-new-0]');
  await until(page, 'choix du club', () => !!document.querySelector('[data-testid=start-career]'));
  await tapOn(page, '[data-testid=start-career]');
  if (!(await until(page, 'bureau du club', () => document.body.dataset.screen === 'hub' && !!window.__kevstade.career(), 15000))) throw new Error("la carrière n'a pas commencé");
  await shot('3-bureau');

  // Bureau : un onglet, le retour revient à l'accueil.
  await tapOn(page, '[data-testid=tab-mercato]');
  await until(page, 'mercato au toucher', () => !!document.querySelector('.tab.on[data-tab=mercato]'));
  await retourVers(page, 'hub', "retour dans le mercato : accueil du bureau", () => document.body.dataset.screen === 'hub' && !!document.querySelector('.tab.on[data-tab=accueil]'));

  // Présentation du match ; le retour ramène au bureau.
  await tapOn(page, '[data-testid=play-match]');
  await until(page, 'présentation du match', () => document.body.dataset.screen === 'intro');
  await retourVers(page, 'hub', 'retour sur la présentation du match : bureau');
  await tapOn(page, '[data-testid=play-match]');
  await until(page, 'présentation du match', () => !!document.querySelector('[data-testid=kickoff]'));
  await tapOn(page, '[data-testid=kickoff]');
  if (!(await until(page, 'le match commence', () => document.body.dataset.screen === 'match' && !!window.__kevstade.match(), 30000))) throw new Error("le match n'a pas commencé");
  // En portrait, le match demande de tourner le téléphone : on le joue à l'horizontale.
  // (l'invite n'existe que pour un écran tactile « grossier » : l'émulateur se déclare parfois en pointeur fin)
  if (await page.evaluate(() => matchMedia('(pointer: coarse)').matches)) check(await page.evaluate(() => getComputedStyle(document.querySelector('.rotate-hint')).display !== 'none'), 'portrait : le match invite à tourner le téléphone');
  await rotate(page, 1);
  await sleep(1500);

  // Stick tactile : un vrai glissement du pouce déplace le joueur contrôlé ; le bouton Tir répond.
  let bouge = false;
  for (let k = 0; k < 4 && !bouge; k++) {
    await enJeu(page);
    const p0 = (await match(page)).me;
    const z = await page.evaluate(() => { const b = document.querySelector('.touch__stick-zone').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
    const a = await screenPoint(page, z.x, z.y);
    const b = await screenPoint(page, z.x + 60, z.y);
    await sh(`input swipe ${a.x} ${a.y} ${b.x} ${b.y} 1500`);
    const p1 = (await match(page)).me;
    bouge = Math.hypot(p1.x - p0.x, p1.y - p0.y) > 0.5;
  }
  check(bouge, 'stick tactile : le joueur se déplace au doigt');
  await enJeu(page);
  check(await tapOn(page, '.tb--tir', { holdMs: 500 }), 'bouton Tir sous le doigt');
  await shot('4-match');

  await enJeu(page);
  const fps = await measureFps(page);
  check(fps >= MIN_FPS, `cadence en match : ${fps.toFixed(0)} images/s (minimum ${MIN_FPS} sur l'émulateur sans carte graphique)`);

  // Bouton retour en plein match : pause ; une deuxième fois : reprise.
  await enJeu(page);
  await back();
  if (await until(page, 'retour en plein match', () => !!document.querySelector('[data-testid=resume]'), 8000)) check((await ecran(page)) === 'match', "retour en plein match : pause (l'appli ne se ferme pas)");
  else await diag('retour en plein match');
  const horloge = (await match(page)).clock;
  await sleep(1200);
  check((await match(page)).clock === horloge, "l'horloge du match est figée en pause");
  await shot('5-pause');
  await back();
  if (await until(page, 'retour en pause', () => !document.querySelector('[data-testid=resume]'), 8000)) check(true, 'retour en pause : le match reprend');
  else await diag('retour en pause');

  // Arrière-plan (bouton accueil) : match en pause, carrière sauvegardée.
  await enJeu(page);
  const cles = () => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('kevstade.slot')));
  for (const k of await cles()) await page.evaluate((c) => localStorage.removeItem(c), k);
  await homeAndBack();
  await sleep(1500);
  const sauve = (await cles()).length > 0;
  const pause = await enPause(page);
  if (!check(sauve && pause, `après un passage en arrière-plan : match en pause et carrière sauvegardée (sauvegarde : ${sauve})`)) await diag('après accueil');

  // Paysage (téléphone tenu à l'horizontale), en pause.
  if (!pause) await back();
  await rotate(page, 1); // le passage par l'écran d'accueil d'Android a pu remettre le portrait
  const land = await page.evaluate(() => {
    const inside = (sel) => { const b = document.querySelector(sel)?.getBoundingClientRect(); return !!b && b.width > 0 && b.left >= -1 && b.right <= innerWidth + 1 && b.top >= -1 && b.bottom <= innerHeight + 1; };
    const c = document.querySelector('#game').getBoundingClientRect();
    return { w: innerWidth, h: innerHeight, landscape: innerWidth > innerHeight, overflow: document.documentElement.scrollWidth > innerWidth + 1, hint: getComputedStyle(document.querySelector('.rotate-hint')).display === 'none', canvas: c.width >= innerWidth - 1 && c.height >= innerHeight - 1, reprendre: inside('[data-testid=resume]'), simuler: inside('[data-testid=sim-rest]') };
  });
  check(land.landscape && !land.overflow && land.hint && land.canvas && land.reprendre && land.simuler, `paysage : match plein écran et menu de pause entier (${JSON.stringify(land)})`);
  await shot('6-paysage');

  // Fin du match simulée au doigt, résultat, puis le retour remonte jusqu'au titre et quitte l'appli.
  await tapOn(page, '[data-testid=sim-rest]');
  if (await until(page, 'résultat après « Simuler la fin du match »', () => document.body.dataset.screen === 'result', 20000)) check(true, 'match simulé jusqu’au bout, résultat affiché');
  await rotate(page, 0);
  await retourVers(page, 'hub', 'retour sur le résultat : bureau');
  await retourVers(page, 'title', 'retour depuis le bureau : titre (carrière gardée)');
  check(await page.evaluate(() => !!document.querySelector('[data-testid=continue]')), 'carrière proposée à la reprise (« Continuer »)');
  await sleep(800);
  await back();
  await sleep(2500);
  if (!check(!(await inForeground()), "retour depuis le titre : l'appli se ferme")) await diag('retour au titre');
} catch (e) {
  error = e;
  finJournal();
}
await finish(error);
