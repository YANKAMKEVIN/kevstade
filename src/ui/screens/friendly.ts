import { clubTeamSetup, awayKit, kitClash } from '../../career/matchSetup';
import { teamStrength } from '../../career/quicksim';
import { createCareer } from '../../career/world';
import type { CareerState, Club } from '../../career/types';
import type { App } from '../../game/app';
import { MatchRunner } from '../../game/matchRunner';
import { friendlyNext, reportFromMatch, verdictOf } from '../../game/praise';
import type { MatchState } from '../../match/types';
import { themeFor } from '../../render/theme';
import { enTete, photoStyle } from '../album/page';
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
    `<button class="card card--club ${app.ui[which] === c.id ? 'sel' : ''}" data-act="f-pick" data-w="${which}" data-id="${c.id}">${crestSvg(c.crest, 30, c.name)}<span class="grow"><b class="small">${esc(c.name)}</b><span class="small muted">Force ${Math.round(teamStrength(w, c))}</span></span></button>`;
  app.show('friendly', () => `
    <section class="screen page">
      ${enTete({ art: 'stade_d1', titre: 'MATCH RAPIDE', retour: 'data-act="title"', action: '<button class="btn btn--big" data-act="f-go" data-testid="friendly-go">COUP D\'ENVOI</button>' })}
      <div class="hub__body hub__body--nu">
        <div class="col-6 panel"><h3 class="h3">TON ÉQUIPE</h3><div class="cards cards--clubs">${list.map((c) => card(c, 'fa')).join('')}</div></div>
        <div class="col-6 panel"><h3 class="h3">ADVERSAIRE</h3><div class="cards cards--clubs">${list.map((c) => card(c, 'fb')).join('')}</div></div>
      </div>
    </section>`);
}

/** Écran de fin du match rapide : verdict, performance, statistiques, puis la suite ; REVANCHE d'un toucher. */
function showFriendlyResult(app: App, a: Club, b: Club, s: MatchState): void {
  const r = reportFromMatch(s, 0, b.name);
  const head = verdictHead(s.config.seed, r);
  const v = verdictOf(r);
  const hasCareer = app.store.summaries().some(Boolean);
  app.show('result', () => `<section class="screen couverture versus" data-testid="result">
    <div class="chip chip--billet enfile" style="--i:0">MATCH RAPIDE</div>
    ${head.title}
    <div class="versus__row photo enfile" style="--i:1;${photoStyle(v === 'victoire' ? 'trophees' : 'vestiaire')}"><div class="versus__team"><span class="ecu">${crestSvg(a.crest, 76, a.name)}</span><div class="n">${esc(a.name)}</div></div><div class="score-big" data-testid="score">${s.score[0]} - ${s.score[1]}</div><div class="versus__team"><span class="ecu">${crestSvg(b.crest, 76, b.name)}</span><div class="n">${esc(b.name)}</div></div></div>
    ${head.line}
    ${nextLine(3, friendlyNext(hasCareer, v))}
    <div class="row versus__actions"><button class="btn btn--big" data-act="f-go">REVANCHE</button><button class="btn btn--blanc" data-act="friendly">CHANGER D'ÉQUIPES</button><button class="btn btn--blanc" data-act="title" data-testid="to-title">MENU</button></div></section>`);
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
 * COUP D'ENVOI, à l'accueil d'un joueur sans carrière : le match commence d'un seul toucher. Le tout premier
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
