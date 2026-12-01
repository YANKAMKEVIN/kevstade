import '@fontsource/bebas-neue/400.css';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow/700.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/800.css';
import './ui/styles.css';
import './ui/grille.css';
import { App } from './game/app';
import type { MatchRunner } from './game/matchRunner';
import { cupsTab, homeTab, hubFrame, standingsTab } from './ui/screens/hub';
import { honoursTab, messagesTab } from './ui/screens/honours';
import { clubTab, marketTab, registerMarket } from './ui/screens/market';
import { registerMatchday, simulateNext, showSeasonEnd } from './ui/screens/matchday';
import { registerSquad, squadTab, tacticsTab } from './ui/screens/squad';
import { registerTitle, showOptions, showTitle } from './ui/screens/title';
import { quickPlay, registerFriendly, showFriendly } from './ui/screens/friendly';
import { userFixture } from './career/season';
import { initNatif } from './native/natif';
import { BOUTONS_RETOUR, actionRetour, type ActionRetour, type EtatRetour } from './native/retour';
import { installMenuNav } from './game/menuNav';

const app = new App(document.getElementById('ui')!);
const canvas = document.getElementById('game') as HTMLCanvasElement;
let runner: MatchRunner | null = null;

const TAB_RENDER: Record<string, () => string> = {
  accueil: () => homeTab(app),
  effectif: () => squadTab(app),
  tactique: () => tacticsTab(app),
  mercato: () => marketTab(app),
  classement: () => standingsTab(app),
  coupes: () => cupsTab(app),
  club: () => clubTab(app),
  palmares: () => honoursTab(app),
  messages: () => messagesTab(app),
};

function openHub(): void {
  app.sound.startMusic();
  app.show('hub', () => hubFrame(app, (TAB_RENDER[app.tab] ?? TAB_RENDER.accueil!)()));
}

const matchHooks = { openHub, canvas, setRunner: (r: MatchRunner | null) => (runner = r) };

registerTitle(app, { openHub, friendly: () => showFriendly(app), quickPlay: () => quickPlay(app, matchHooks) });
registerFriendly(app, matchHooks);
registerSquad(app);
registerMarket(app);
registerMatchday(app, matchHooks);
app.on('tab', (el) => {
  app.tab = el.dataset.tab ?? 'accueil';
  app.ui.selPlayer = null;
  if (document.body.dataset.screen !== 'hub') openHub();
  else {
    app.refresh();
    app.root.querySelector('.screen')?.scrollTo(0, 0);
  }
  if (app.tab === 'messages') app.persist();
});
app.on('view-div', (el) => {
  app.ui.viewDiv = Number(el.dataset.div);
  app.refresh();
});
app.on('hub-options', () => showOptions(app, openHub));
app.on('hub-quit', () => {
  app.persist();
  app.save = null;
  app.slot = -1;
  showTitle(app);
});

window.addEventListener('pointerdown', () => app.sound.unlock(), { once: true });
window.addEventListener('keydown', () => app.sound.unlock(), { once: true });
document.addEventListener('visibilitychange', () => {
  app.sound.setHidden(document.hidden);
  if (document.hidden) {
    runner?.setPaused(true);
    if (app.save) app.persist();
  }
});

/** Bouton « retour » de l'écran affiché, s'il en a un. */
const boutonRetour = (): HTMLElement | null => {
  for (const sel of BOUTONS_RETOUR) {
    const b = app.root.querySelector<HTMLElement>(sel);
    if (b) return b;
  }
  return null;
};

const etatRetour = (): EtatRetour => ({
  ecran: document.body.dataset.screen ?? 'title',
  pause: runner?.isPaused ?? false,
  fini: runner?.state.phase === 'fulltime',
  onglet: app.tab,
  bouton: !!boutonRetour(),
});

function retour(a: Exclude<ActionRetour, 'quitter'>): void {
  if (a === 'pause' || a === 'reprendre') runner?.setPaused(a === 'pause');
  else if (a === 'accueil') app.root.querySelector<HTMLElement>('[data-act=tab][data-tab=accueil]')?.click();
  else if (a === 'menu') app.root.querySelector<HTMLElement>('[data-act=hub-quit]')?.click();
  else if (a === 'hub') openHub();
  else if (a === 'bouton') boutonRetour()?.click();
  else if (a === 'titre') showTitle(app);
}

// Appli Android : bouton retour et mise en arrière-plan (sans effet dans le navigateur).
initNatif({
  etatRetour,
  retour,
  veille: (active: boolean) => {
    app.sound.setHidden(active);
    if (!active) return;
    runner?.setPaused(true);
    if (app.save) app.persist();
  },
});

// Clavier et manette dans les menus : Échap ou B suivent la même règle que le bouton retour du
// téléphone (au titre, rien : on ne quitte pas une page web).
installMenuNav(app, {
  runner: () => runner,
  back: () => {
    const a = actionRetour(etatRetour());
    if (a !== 'quitter') retour(a);
  },
});

showTitle(app);
document.getElementById('loader')?.classList.add('done');

/** Accroches pour le parcours automatisé (bot e2e). */
declare global {
  interface Window {
    __kevstade: unknown;
  }
}
window.__kevstade = {
  screen: () => document.body.dataset.screen,
  career: () => app.save?.career ?? null,
  match: () => (runner ? { phase: runner.state.phase, score: runner.state.score, half: runner.state.half, clock: runner.state.clock, controlled: runner.state.controlled, paused: runner.isPaused, me: { ...runner.state.players[runner.state.controlled]!.pos } } : null),
  setAuto: (on: boolean, speed = 1) => {
    if (runner) {
      runner.auto = on;
      runner.timeScale = speed;
    }
  },
  simulateRest: () => runner?.simulateRest(),
  userFixture: () => (app.save ? userFixture(app.save.career) : null),
  simulateEvent: () => simulateNext(app),
  seasonEnd: () => showSeasonEnd(app),
  storageKeys: () => Object.keys(localStorage),
  summaryLoads: () => app.store.summaryLoads,
  /** Coût des images du match en cours (tests de performance). */
  perf: () => (runner ? { ...runner.stats.summary(), degraded: runner.degraded, dpr: (canvas.width / Math.max(1, canvas.clientWidth)) } : null),
  resetPerf: () => runner?.stats.reset(),
};
