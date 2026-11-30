import '@fontsource/bebas-neue/400.css';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow/700.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/800.css';
import './ui/styles.css';
import { App } from './game/app';
import type { MatchRunner } from './game/matchRunner';
import { cupsTab, homeTab, hubFrame, standingsTab } from './ui/screens/hub';
import { honoursTab, messagesTab } from './ui/screens/honours';
import { clubTab, marketTab, registerMarket } from './ui/screens/market';
import { registerMatchday, simulateNext, showSeasonEnd } from './ui/screens/matchday';
import { registerSquad, squadTab, tacticsTab } from './ui/screens/squad';
import { registerTitle, showOptions, showTitle } from './ui/screens/title';
import { showFriendly } from './ui/screens/friendly';
import { userFixture } from './career/season';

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

registerTitle(app, { openHub, friendly: () => showFriendly(app, { ...matchHooks, back: () => showTitle(app) }) });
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
  match: () => (runner ? { phase: runner.state.phase, score: runner.state.score, half: runner.state.half, clock: runner.state.clock, controlled: runner.state.controlled, paused: runner.isPaused } : null),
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
