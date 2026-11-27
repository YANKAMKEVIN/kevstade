import { clubTeamSetup, awayKit, kitClash } from '../../career/matchSetup';
import { teamStrength } from '../../career/quicksim';
import { createCareer } from '../../career/world';
import type { CareerState, Club } from '../../career/types';
import type { App } from '../../game/app';
import { MatchRunner } from '../../game/matchRunner';
import { themeFor } from '../../render/theme';
import { artBg } from '../art';
import { crestSvg } from '../crest';
import { esc } from '../dom';
import type { MatchHooks } from './matchday';

let world: CareerState | null = null;
const getWorld = (): CareerState => (world ??= createCareer({ seed: 2026, managerName: '', clubId: 'fc-quartier-nord' }));

function clubs(): Club[] {
  const w = getWorld();
  return Object.values(w.clubs).sort((a, b) => teamStrength(w, b) - teamStrength(w, a));
}

export function showFriendly(app: App, hooks: MatchHooks & { back: () => void }): void {
  const list = clubs();
  app.ui.fa ??= list[0]!.id;
  app.ui.fb ??= list[1]!.id;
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
  app.on('f-pick', (el) => {
    app.ui[el.dataset.w!] = el.dataset.id;
    app.refresh();
  });
  app.on('f-go', () => {
    const a = w.clubs[app.ui.fa as string]!;
    const b = w.clubs[app.ui.fb as string]!;
    const runner = new MatchRunner(app, hooks.canvas, {
      home: clubTeamSetup(w, a),
      away: awayKit(clubTeamSetup(w, b), kitClash(a, b) || a.id === b.id, a.kit.primary),
      humanSide: 0,
      knockout: false,
      theme: themeFor(Math.max(0, a.division), a.division < 0),
      label: 'Match rapide',
      crowd: 0.9,
      onEnd: (s) => {
        hooks.setRunner(null);
        app.show('result', () => `<section class="screen versus" style="${artBg('vestiaire', 0.6)}" data-testid="result">
          <div class="h2">MATCH RAPIDE</div>
          <div class="versus__row"><div class="versus__team">${crestSvg(a.crest, 90, a.name)}<div class="n">${esc(a.name)}</div></div><div class="score-big">${s.score[0]} - ${s.score[1]}</div><div class="versus__team">${crestSvg(b.crest, 90, b.name)}<div class="n">${esc(b.name)}</div></div></div>
          <div class="row" style="justify-content:center"><button class="btn btn--big" data-act="f-go">REJOUER</button><button class="btn btn--ghost" data-act="friendly">CHANGER D'ÉQUIPES</button><button class="btn btn--ghost" data-act="title" data-testid="to-title">MENU</button></div></section>`);
      },
    });
    hooks.setRunner(runner);
    runner.start();
  });
}
