import { clubTeamSetup, awayKit, kitClash } from '../../career/matchSetup';
import { teamStrength } from '../../career/quicksim';
import { createCareer } from '../../career/world';
import type { CareerState, Club } from '../../career/types';
import type { App } from '../../game/app';
import { MatchRunner } from '../../game/matchRunner';
import { friendlyNext, reportFromMatch, verdictOf } from '../../game/praise';
import type { MatchState } from '../../match/types';
import { themeFor } from '../../render/theme';
import { artBg } from '../art';
import { crestSvg } from '../crest';
import { esc } from '../dom';
import { nextLine, verdictHead } from '../verdict';
import type { MatchHooks } from './matchday';

let world: CareerState | null = null;
const getWorld = (): CareerState => (world ??= createCareer({ seed: 2026, managerName: '', clubId: 'fc-quartier-nord' }));

function clubs(): Club[] {
  const w = getWorld();
  return Object.values(w.clubs).sort((a, b) => teamStrength(w, b) - teamStrength(w, a));
}

/** Clubs du match rapide : ceux choisis, sinon les deux plus forts. */
function picks(app: App): [Club, Club] {
  const list = clubs();
  app.ui.fa ??= list[0]!.id;
  app.ui.fb ??= list[1]!.id;
  const w = getWorld();
  return [w.clubs[app.ui.fa as string]!, w.clubs[app.ui.fb as string]!];
}

export function showFriendly(app: App): void {
  const list = clubs();
  picks(app);
  const w = getWorld();
  const card = (c: Club, which: 'fa' | 'fb'): string =>
    `<button class="card ${app.ui[which] === c.id ? 'sel' : ''}" style="padding:8px" data-act="f-pick" data-w="${which}" data-id="${c.id}"><div class="row">${crestSvg(c.crest, 30, c.name)}<div class="grow"><b class="small">${esc(c.name)}</b><div class="small muted">Force ${Math.round(teamStrength(w, c))}</div></div></div></button>`;
  app.show('friendly', () => `
    <section class="screen" style="${artBg('stade_d1', 0.65)}">
      <div class="row"><button class="btn btn--ghost btn--small" data-act="title">← RETOUR</button><div class="spacer"></div><button class="btn btn--big" data-act="f-go" data-testid="friendly-go">JOUER</button></div>
      <h1 class="h1" style="margin:14px 0">MATCH RAPIDE</h1>
      <div class="hub__body" style="padding:0">
        <div class="col-6 panel"><h3 class="h3">TON ÉQUIPE</h3><div class="cards" style="grid-template-columns:repeat(auto-fill,minmax(170px,1fr))">${list.map((c) => card(c, 'fa')).join('')}</div></div>
        <div class="col-6 panel"><h3 class="h3">ADVERSAIRE</h3><div class="cards" style="grid-template-columns:repeat(auto-fill,minmax(170px,1fr))">${list.map((c) => card(c, 'fb')).join('')}</div></div>
      </div>
    </section>`);
}

/** Écran de fin du match rapide : verdict, performance, statistiques, puis la suite ; REJOUER d'un toucher. */
function showFriendlyResult(app: App, a: Club, b: Club, s: MatchState): void {
  const r = reportFromMatch(s, 0, b.name);
  const head = verdictHead(s.config.seed, r);
  const v = verdictOf(r);
  const hasCareer = app.store.summaries().some(Boolean);
  app.show('result', () => `<section class="screen versus" style="${artBg(v === 'victoire' ? 'trophees' : 'vestiaire', 0.6)}" data-testid="result">
    <div class="h2 enfile" style="--i:0;margin:0">MATCH RAPIDE</div>
    ${head.title}
    <div class="versus__row enfile" style="--i:1"><div class="versus__team">${crestSvg(a.crest, 90, a.name)}<div class="n">${esc(a.name)}</div></div><div class="score-big" data-testid="score">${s.score[0]} - ${s.score[1]}</div><div class="versus__team">${crestSvg(b.crest, 90, b.name)}<div class="n">${esc(b.name)}</div></div></div>
    ${head.line}
    ${nextLine(3, friendlyNext(hasCareer, v))}
    <div class="row" style="justify-content:center"><button class="btn btn--big" data-act="f-go">REJOUER</button><button class="btn btn--ghost" data-act="friendly">CHANGER D'ÉQUIPES</button><button class="btn btn--ghost" data-act="title" data-testid="to-title">MENU</button></div></section>`);
  if (v === 'victoire') app.sound.confirm();
}

/** Lance un match rapide entre les clubs choisis. */
export function startFriendly(app: App, hooks: MatchHooks, label = 'Match rapide'): void {
  const [a, b] = picks(app);
  const runner = new MatchRunner(app, hooks.canvas, {
    home: clubTeamSetup(getWorld(), a),
    away: awayKit(clubTeamSetup(getWorld(), b), kitClash(a, b) || a.id === b.id, a.kit.primary),
    humanSide: 0,
    knockout: false,
    theme: themeFor(Math.max(0, a.division), a.division < 0),
    label,
    crowd: 0.9,
    onEnd: (s) => {
      hooks.setRunner(null);
      showFriendlyResult(app, a, b, s);
    },
  });
  hooks.setRunner(runner);
  runner.start();
}

/**
 * JOUER, à l'accueil d'un joueur sans carrière : le match commence d'un seul toucher. Le tout premier
 * (main fantôme) oppose le meilleur club au plus modeste, pour apprendre le geste sans être écrasé.
 */
export function quickPlay(app: App, hooks: MatchHooks): void {
  const first = !app.settings.guideDone;
  if (first) {
    const list = clubs();
    app.ui.fa = list[0]!.id;
    app.ui.fb = list[list.length - 1]!.id;
  }
  startFriendly(app, hooks, first ? 'Premier match' : 'Match rapide');
}

export function registerFriendly(app: App, hooks: MatchHooks): void {
  app.on('f-pick', (el) => {
    app.ui[el.dataset.w!] = el.dataset.id;
    app.refresh();
  });
  app.on('f-go', () => startFriendly(app, hooks));
}
