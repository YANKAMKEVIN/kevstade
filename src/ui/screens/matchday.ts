import { CUP_ROUND_NAMES, STARS_ROUND_NAMES } from '../../career/calendar';
import { formatMoney } from '../../career/finance';
import { clubTeamSetup, awayKit, kitClash } from '../../career/matchSetup';
import { CUP_NAME, DIVISION_NAMES, STARS_NAME } from '../../career/names';
import { fullName } from '../../career/players';
import { currentEvent, endSeason, eventFixtures, playEvent, userFixture, type EventOutcome, type LiveResult, type SeasonReport } from '../../career/season';
import { ACHIEVEMENTS } from '../../career/achievements';
import type { CareerState, Fixture } from '../../career/types';
import { myClub } from '../../career/world';
import type { App } from '../../game/app';
import { MatchRunner } from '../../game/matchRunner';
import type { MatchState } from '../../match/types';
import { themeFor } from '../../render/theme';
import { artBg, stadiumArt } from '../art';
import { crestSvg } from '../crest';
import { esc, ordinal, toast } from '../dom';
import { clubCell } from '../fmt';
import { trophySvg } from './honours';
import { careerNext, reportFromMatch, verdictOf, type MatchReport } from '../../game/praise';
import { nextLine, verdictHead } from '../verdict';

export interface MatchHooks {
  openHub: () => void;
  canvas: HTMLCanvasElement;
  setRunner: (r: MatchRunner | null) => void;
}

function compTitle(st: CareerState, f: Fixture): string {
  if (f.comp === 'league') return `${DIVISION_NAMES[st.clubs[st.clubId]!.division]} · Journée ${f.round}`;
  if (f.comp === 'cup') return `${CUP_NAME} · ${CUP_ROUND_NAMES[f.round - 1]}`;
  return `${STARS_NAME} · ${STARS_ROUND_NAMES[f.round - 1]}`;
}

export function showIntro(app: App, hooks: MatchHooks): void {
  const st = app.career;
  const f = userFixture(st);
  if (!f) return;
  const home = st.clubs[f.home]!;
  const away = st.clubs[f.away]!;
  const isFinalStars = f.comp === 'stars' && f.round === 3;
  app.show('intro', () => `
    <section class="screen versus" style="${artBg(stadiumArt(home.division < 0 ? 0 : home.division, isFinalStars), 0.35)}">
      <div class="chip chip--jaune" style="font-family:var(--titre);font-size:18px;letter-spacing:2px">${esc(compTitle(st, f))}</div>
      <div class="versus__row">
        <div class="versus__team">${crestSvg(home.crest, 130, home.name)}<div class="n">${esc(home.name)}</div></div>
        <div class="versus__vs">VS</div>
        <div class="versus__team">${crestSvg(away.crest, 130, away.name)}<div class="n">${esc(away.name)}</div></div>
      </div>
      <div class="row" style="justify-content:center"><button class="btn btn--big" data-act="kickoff" data-testid="kickoff">COUP D'ENVOI</button><button class="btn btn--ghost" data-act="tab" data-tab="tactique">TACTIQUE</button></div>
      <p class="small muted">${f.comp !== 'league' ? 'Élimination directe : but en or puis tirs au but en cas d\'égalité.' : 'Tu contrôles le joueur marqué d\'un anneau jaune.'}</p>
    </section>`);
  app.on('kickoff', () => startLive(app, hooks));
}

function startLive(app: App, hooks: MatchHooks): void {
  const st = app.career;
  const f = userFixture(st);
  if (!f) return;
  const me = myClub(st);
  const opp = st.clubs[f.home === st.clubId ? f.away : f.home]!;
  const home = st.clubs[f.home]!;
  // Le club du joueur est toujours le camp 0 (il attaque vers la droite).
  const mine = clubTeamSetup(st, me);
  const theirs = awayKit(clubTeamSetup(st, opp), kitClash(me, opp), me.kit.primary);
  const isFinalStars = f.comp === 'stars' && f.round === 3;
  const runner = new MatchRunner(app, hooks.canvas, {
    home: mine,
    away: theirs,
    humanSide: 0,
    knockout: f.comp !== 'league',
    theme: themeFor(home.division < 0 ? 0 : home.division, isFinalStars),
    label: compTitle(st, f),
    crowd: home.division < 0 ? 1 : 1 - home.division * 0.22,
    onEnd: (s) => {
      hooks.setRunner(null);
      const live = toLiveResult(st, f, s);
      const out = playEvent(st, live);
      app.persist();
      showResult(app, out, s);
    },
  });
  hooks.setRunner(runner);
  runner.start();
}

/** Convertit l'état final du match (camp 0 = nous) en résultat du point de vue domicile/extérieur. */
export function toLiveResult(st: CareerState, f: Fixture, s: MatchState): LiveResult {
  const weAreHome = f.home === st.clubId;
  const ours = s.score[0];
  const theirs = s.score[1];
  const oppId = weAreHome ? f.away : f.home;
  const scorers = s.goals
    .filter((g) => g.scorer >= 0 && s.players[g.scorer]?.side === g.side)
    .map((g) => ({ playerId: s.players[g.scorer]!.setup.id, clubId: g.side === 0 ? st.clubId : oppId, minute: g.minute }));
  const res: LiveResult = { hg: weAreHome ? ours : theirs, ag: weAreHome ? theirs : ours, scorers, eclairGoals: s.goals.filter((g) => g.side === 0 && g.eclair).length };
  if (s.shootout) res.pens = weAreHome ? [s.shootout[0], s.shootout[1]] : [s.shootout[1], s.shootout[0]];
  return res;
}

export function simulateNext(app: App): void {
  const st = app.career;
  const f = userFixture(st);
  const out = playEvent(st);
  app.persist();
  if (f) showResult(app, out, null);
  else {
    toast(`${out.event.label} : résultats disponibles`, 'info');
    app.refresh();
  }
}

function statRow(label: string, a: number, b: number, fmt = (v: number) => String(v)): string {
  const t = a + b || 1;
  return `<div class="stat-row"><span>${fmt(a)}</span><div><div class="mid">${label}</div><div class="stat-bars"><i style="width:${(a / t) * 100}%;background:var(--jaune)"></i><i style="width:${(b / t) * 100}%;background:var(--turquoise)"></i></div></div><span style="text-align:right">${fmt(b)}</span></div>`;
}

export function showResult(app: App, out: EventOutcome, s: MatchState | null): void {
  const st = app.career;
  const f = out.userFixture!;
  const home = st.clubs[f.home]!;
  const away = st.clubs[f.away]!;
  const weAreHome = f.home === st.clubId;
  const gf = weAreHome ? f.hg : f.ag;
  const ga = weAreHome ? f.ag : f.hg;
  const opp = weAreHome ? away : home;
  const report: MatchReport = s
    ? reportFromMatch(s, 0, opp.name)
    : {
        gf,
        ga,
        pens: f.pens ? (weAreHome ? [f.pens[0], f.pens[1]] : [f.pens[1], f.pens[0]]) : null,
        goals: [...f.scorers].sort((x, y) => x.minute - y.minute).map((x) => ({ mine: x.clubId === st.clubId, scorer: st.players[x.playerId] ? fullName(st.players[x.playerId]!) : '', eclair: false })),
        stats: null,
        opponent: opp.name,
      };
  const won = verdictOf(report) === 'victoire';
  const head = verdictHead(s?.config.seed ?? st.season * 31 + f.round, report);
  const nextEv = currentEvent(st);
  const nextFx = nextEv ? userFixture(st) : null;
  const nextOpp = nextFx ? st.clubs[nextFx.home === st.clubId ? nextFx.away : nextFx.home] : undefined;
  const next = careerNext(nextEv ? `${nextEv.label}${nextOpp ? ` contre ${nextOpp.name}` : ''}` : null);
  const side = (clubId: string): string => f.scorers.filter((x) => x.clubId === clubId).map((x) => `${esc(st.players[x.playerId] ? fullName(st.players[x.playerId]!) : '?')} ${x.minute}'`).join('<br>');
  const others = eventFixtures(st, out.event).filter((x) => x !== f).slice(0, 8);
  const statsHtml = s
    ? (() => {
        const ia = weAreHome ? 0 : 1;
        const A = s.stats[ia]!;
        const B = s.stats[1 - ia]!;
        const pt = A.possessionTime + B.possessionTime || 1;
        return `<div class="panel enfile" style="--i:3;max-width:520px;width:100%;margin:0 auto;display:grid;gap:8px">
          ${statRow('Possession', Math.round((A.possessionTime / pt) * 100), Math.round((B.possessionTime / pt) * 100), (v) => `${v}%`)}
          ${statRow('Tirs', A.shots, B.shots)}${statRow('Cadrés', A.onTarget, B.onTarget)}${statRow('Passes', A.passes, B.passes)}${statRow('Tacles réussis', A.tackles, B.tackles)}${statRow('Arrêts', A.saves, B.saves)}</div>`;
      })()
    : '';
  const ach = out.newAchievements.map((id) => ACHIEVEMENTS.find((a) => a.id === id)!).filter(Boolean);
  app.show('result', () => `
    <section class="screen versus" style="${artBg(won ? 'trophees' : 'vestiaire', 0.6)};justify-content:flex-start;padding-top:28px" data-testid="result">
      <div class="chip chip--jaune" style="font-family:var(--titre);font-size:18px;letter-spacing:2px">${esc(out.event.label)}</div>
      ${head.title}
      <div class="versus__row enfile" style="--i:1">
        <div class="versus__team">${crestSvg(home.crest, 86, home.name)}<div class="n" style="font-size:24px">${esc(home.name)}</div></div>
        <div class="score-big" data-testid="score">${f.hg} - ${f.ag}</div>
        <div class="versus__team">${crestSvg(away.crest, 86, away.name)}<div class="n" style="font-size:24px">${esc(away.name)}</div></div>
      </div>
      ${f.pens ? `<div class="h3">Tirs au but : ${f.pens[0]} - ${f.pens[1]}</div>` : ''}
      ${head.line}
      <div class="scorers"><div class="r">${side(f.home)}</div><div class="l">${side(f.away)}</div></div>
      ${statsHtml}
      <div class="row enfile" style="--i:3;justify-content:center">
        ${out.income ? `<span class="chip chip--vert">Recette : ${formatMoney(out.income)}</span>` : ''}
        <span class="chip">Salaires : −${formatMoney(out.wages)}</span>
        ${out.progressed.length ? `<span class="chip chip--turq">Progression : ${out.progressed.map((id) => esc(st.players[id]?.last ?? '')).join(', ')}</span>` : ''}
        ${out.injuries.length ? `<span class="chip chip--corail">Blessé : ${out.injuries.map((id) => esc(st.players[id]?.last ?? '')).join(', ')}</span>` : ''}
      </div>
      ${ach.map((a) => `<div class="ach enfile" style="--i:4;background:rgba(255,212,0,.15)"><span class="medal">★</span><div><b>Succès débloqué : ${esc(a.name)}</b><div class="small muted">${esc(a.desc)}</div></div></div>`).join('')}
      ${nextLine(5, next)}
      ${others.length ? `<div class="panel" style="max-width:560px;width:100%"><h3 class="h3">AUTRES RÉSULTATS</h3><table class="t">${others.map((x) => `<tr><td>${clubCell(st.clubs[x.home], 18)}</td><td class="num" style="text-align:center">${x.hg} - ${x.ag}${x.pens ? '*' : ''}</td><td>${clubCell(st.clubs[x.away], 18)}</td></tr>`).join('')}</table></div>` : ''}
      <button class="btn btn--big" data-act="to-hub" data-testid="continue-result">CONTINUER</button>
    </section>`);
  if (won) app.sound.confirm();
}

export function showSeasonEnd(app: App): void {
  const st = app.career;
  const before = st.clubs[st.clubId]!.division;
  const r: SeasonReport = endSeason(st);
  app.persist();
  const me = myClub(st);
  const headline = r.champion ? `CHAMPION DE ${DIVISION_NAMES[before]!.toUpperCase()} !` : r.promoted ? `MONTÉE EN ${DIVISION_NAMES[me.division]!.toUpperCase()} !` : r.relegated ? 'RELÉGATION…' : `${ordinal(r.summary.position).toUpperCase()} DE ${DIVISION_NAMES[before]!.toUpperCase()}`;
  const ach = r.newAchievements.map((id) => ACHIEVEMENTS.find((a) => a.id === id)!).filter(Boolean);
  app.show('season-end', () => `
    <section class="screen versus" style="${artBg(r.champion || r.promoted ? 'trophees' : 'bureau', 0.55)};justify-content:flex-start;padding-top:28px" data-testid="season-report">
      <div class="chip chip--jaune" style="font-family:var(--titre);font-size:18px;letter-spacing:2px">BILAN DE LA SAISON ${r.summary.season}</div>
      ${r.champion || r.promoted ? trophySvg(r.champion ? 'league' : 'promotion', 110) : ''}
      <h1 class="h1" style="color:${r.relegated ? 'var(--corail)' : 'var(--jaune)'}">${headline}</h1>
      <div class="panel" style="max-width:640px;width:100%;text-align:left">
        <table class="t">
          <tr><td>Classement final</td><td class="num">${ordinal(r.summary.position)}</td></tr>
          <tr><td>${CUP_NAME}</td><td class="num">${esc(r.summary.cupRound)}</td></tr>
          <tr><td>${STARS_NAME}</td><td class="num">${esc(r.summary.starsRound ?? 'Non qualifié')}</td></tr>
          <tr><td>Champion</td><td class="num">${esc(r.summary.champion)}</td></tr>
          <tr><td>Meilleur buteur de la division</td><td class="num">${esc(r.summary.topScorer)} · ${r.summary.topScorerGoals}</td></tr>
          <tr><td>Prime de classement</td><td class="num">${formatMoney(r.prize)}</td></tr>
        </table>
        <h3 class="h3" style="margin-top:12px">OBJECTIFS DU PRÉSIDENT</h3>
        ${r.objectives.map((o) => `<div class="row"><span class="chip ${o.done ? 'chip--vert' : 'chip--corail'}">${o.done ? 'RÉUSSI' : 'MANQUÉ'}</span>${esc(o.label)}</div>`).join('')}
        ${r.youth.length ? `<p>Centre de formation : <b>${r.youth.map(esc).join(', ')}</b> rejoignent l'effectif.</p>` : ''}
        ${r.retired.length ? `<p class="muted">Retraite : ${r.retired.map(esc).join(', ')}.</p>` : ''}
        <p class="small muted">Saison ${st.season} : ${esc(DIVISION_NAMES[me.division]!)}. Nouveaux objectifs : ${st.objectives.map((o) => esc(o.label)).join(' · ')}.</p>
      </div>
      ${ach.map((a) => `<div class="ach" style="background:rgba(255,212,0,.15)"><span class="medal">★</span><div><b>Succès débloqué : ${esc(a.name)}</b><div class="small muted">${esc(a.desc)}</div></div></div>`).join('')}
      <button class="btn btn--big" data-act="to-hub" data-testid="next-season">SAISON ${st.season} →</button>
    </section>`);
}

export function registerMatchday(app: App, hooks: MatchHooks): void {
  app.on('play-match', () => {
    if (!currentEvent(app.career)) return;
    showIntro(app, hooks);
  });
  app.on('sim-match', () => simulateNext(app));
  app.on('season-end', () => showSeasonEnd(app));
  app.on('to-hub', () => hooks.openHub());
}
