import { createRng, type Rng } from '../core/rng';
import { clamp } from '../core/vec';
import { checkAchievements } from './achievements';
import { CUP_ROUNDS, CUP_ROUND_NAMES, STARS_ROUNDS, STARS_ROUND_NAMES, drawCupRound, fixtureWinner } from './calendar';
import { CUP_PRIZE, LEAGUE_PRIZE, SPONSOR, STARS_PRIZE, formatMoney, gateIncome, wageBill } from './finance';
import { aiSignings, generateOffers } from './market';
import { addNews } from './news';
import { agePlayer, fairWage, fullName, generatePlayer, overall, trainPlayer } from './players';
import { quickSim, type SimResult } from './quicksim';
import { PROMOTED, RELEGATED, positionOf, standings } from './table';
import { CUP_NAME, DIVISION_NAMES, STARS_NAME } from './names';
import { DIVISION_LEVEL, autoLineup, clubsInDivision, fillSquad, newPlayerId, pickStarsClubs, scheduleSeason, spawnStar } from './world';
import type { CalendarEvent, CareerState, Club, Fixture, Objective, SeasonSummary } from './types';

/** Résultat d'un match joué en direct par l'humain. */
export interface LiveResult extends SimResult {
  eclairGoals: number;
}

export function withRng<T>(st: CareerState, fn: (rng: Rng) => T): T {
  const rng = createRng(st.rngState);
  const out = fn(rng);
  st.rngState = rng.state();
  return out;
}

export const currentEvent = (st: CareerState): CalendarEvent | null => st.calendar[st.eventIndex] ?? null;

export function eventFixtures(st: CareerState, ev: CalendarEvent): Fixture[] {
  return st.fixtures.filter((f) => f.comp === ev.comp && f.round === ev.round);
}

/** Le match du club du joueur pour l'événement courant (null si non concerné). */
export function userFixture(st: CareerState): Fixture | null {
  const ev = currentEvent(st);
  if (!ev) return null;
  return eventFixtures(st, ev).find((f) => !f.played && (f.home === st.clubId || f.away === st.clubId)) ?? null;
}

function applyResult(st: CareerState, f: Fixture, r: SimResult): void {
  f.played = true;
  f.hg = r.hg;
  f.ag = r.ag;
  f.scorers = r.scorers;
  if (r.pens) f.pens = r.pens;
  for (const id of [...(st.clubs[f.home]?.lineup ?? []), ...(st.clubs[f.away]?.lineup ?? [])]) {
    const p = st.players[id];
    if (p) p.season.apps++;
  }
  for (const s of r.scorers) {
    const p = st.players[s.playerId];
    if (p) p.season.goals++;
  }
  // Forme : la victoire donne des ailes.
  const res = r.hg === r.ag ? 0 : r.hg > r.ag ? 1 : -1;
  for (const [clubId, sign] of [[f.home, res], [f.away, -res]] as const) {
    for (const id of st.clubs[clubId]?.lineup ?? []) {
      const p = st.players[id];
      if (p) p.form = clamp(p.form + sign * 0.06 + (0.6 - p.form) * 0.1, 0.1, 1);
    }
  }
}

export interface EventOutcome {
  event: CalendarEvent;
  userFixture: Fixture | null;
  newAchievements: string[];
  income: number;
  wages: number;
  injuries: string[];
  progressed: string[];
}

/**
 * Joue l'événement courant du calendrier : le match de l'humain (résultat fourni ou simulé)
 * et tous les autres matchs, puis la semaine (entraînement, finances, blessures, offres).
 */
export function playEvent(st: CareerState, live?: LiveResult): EventOutcome {
  const ev = currentEvent(st);
  if (!ev || st.seasonOver) throw new Error('Saison terminée : passez au bilan');
  const me = st.clubs[st.clubId]!;
  const uf = userFixture(st);
  const out: EventOutcome = { event: ev, userFixture: uf, newAchievements: [], income: 0, wages: 0, injuries: [], progressed: [] };

  withRng(st, (rng) => {
    for (const c of Object.values(st.clubs)) if (c.id !== st.clubId) autoLineup(st, c);
    if (me.lineup.length < 5 || me.lineup.some((id) => (st.players[id]?.injury ?? 0) > 0)) autoLineup(st, me);
    const knockout = ev.comp !== 'league';
    for (const f of eventFixtures(st, ev)) {
      if (f.played) continue;
      const home = st.clubs[f.home]!;
      const away = st.clubs[f.away]!;
      if (f === uf && live) applyResult(st, f, live);
      else applyResult(st, f, quickSim(st, home, away, knockout, rng, ev.comp === 'stars' && ev.round === STARS_ROUNDS));
    }
    if (uf) recordUserMatch(st, uf, live?.eclairGoals ?? 0, out);
    if (knockout) advanceKnockout(st, ev, rng);
    weekly(st, rng, uf, out);
  });

  st.eventIndex++;
  if (st.eventIndex >= st.calendar.length) st.seasonOver = true;
  out.newAchievements = checkAchievements(st);
  return out;
}

function recordUserMatch(st: CareerState, f: Fixture, eclairGoals: number, out: EventOutcome): void {
  const home = f.home === st.clubId;
  const gf = home ? f.hg : f.ag;
  const ga = home ? f.ag : f.hg;
  const t = st.totals;
  t.played++;
  t.gf += gf;
  t.ga += ga;
  t.eclairGoals += eclairGoals;
  let won = gf > ga;
  if (gf === ga && f.pens) won = home ? f.pens[0] > f.pens[1] : f.pens[1] > f.pens[0];
  if (gf > ga) t.won++;
  else if (gf < ga) t.lost++;
  else t.drawn++;
  st.board = clamp(st.board + (won ? 2 : gf === ga ? 0 : -2), 0, 100);
  const me = st.clubs[st.clubId]!;
  if (home) {
    const att = 0.55 + st.board / 250 + (f.comp !== 'league' ? 0.2 : 0);
    const inc = gateIncome(me, me.division, att);
    st.balance += inc;
    out.income += inc;
  }
}

/** Qualifiés du tour suivant + primes de coupe. */
function advanceKnockout(st: CareerState, ev: CalendarEvent, rng: Rng): void {
  const total = ev.comp === 'cup' ? CUP_ROUNDS : STARS_ROUNDS;
  const fx = eventFixtures(st, ev);
  const winners = fx.map(fixtureWinner).filter((w): w is string => !!w);
  const prizes = ev.comp === 'cup' ? CUP_PRIZE : STARS_PRIZE;
  const name = ev.comp === 'cup' ? CUP_NAME : STARS_NAME;
  const names = ev.comp === 'cup' ? CUP_ROUND_NAMES : STARS_ROUND_NAMES;
  if (winners.includes(st.clubId)) {
    const prize = prizes[ev.round - 1] ?? 0;
    st.balance += prize;
    if (ev.round < total) addNews(st, `${name} : qualifiés !`, `Victoire en ${names[ev.round - 1]?.toLowerCase()}. Prime : ${formatMoney(prize)}.`, 'bonne');
  } else if (fx.some((f) => f.home === st.clubId || f.away === st.clubId)) {
    addNews(st, `${name} : éliminés`, `L'aventure s'arrête en ${names[ev.round - 1]?.toLowerCase()}.`, 'mauvaise');
  }
  if (ev.round < total) {
    st.fixtures.push(...drawCupRound(ev.comp as 'cup' | 'stars', ev.round + 1, winners, rng));
  } else {
    const champ = winners[0];
    if (champ === st.clubId) {
      const me = st.clubs[st.clubId]!;
      st.trophies.push({ season: st.season, comp: ev.comp as 'cup' | 'stars', division: me.division, label: name });
      st.board = clamp(st.board + 15, 0, 100);
      addNews(st, `🏆 ${name} remportée !`, `${me.name} soulève la ${name} ! Toute la ville est en fête.`, 'bonne');
    } else if (champ) {
      addNews(st, `${name}`, `${st.clubs[champ]?.name} remporte la ${name}.`, 'info');
    }
  }
}

function weekly(st: CareerState, rng: Rng, uf: Fixture | null, out: EventOutcome): void {
  const me = st.clubs[st.clubId]!;
  const played = new Set(uf ? me.lineup : []);
  for (const c of Object.values(st.clubs)) {
    const focus = c.id === st.clubId ? st.training : 'equilibre';
    const trainLvl = c.facilities.training;
    for (const id of c.squad) {
      const p = st.players[id]!;
      if (p.injury > 0) {
        p.injury = Math.max(0, p.injury - (c.facilities.medical >= 3 ? 2 : 1));
        continue;
      }
      const before = overall(p);
      trainPlayer(p, focus, trainLvl, c.id === st.clubId ? played.has(id) : c.lineup.includes(id), rng);
      if (c.id === st.clubId && overall(p) > before) out.progressed.push(id);
      const injRisk = (focus === 'physique' ? 0.016 : focus === 'repos' ? 0.003 : 0.01) * (1 - c.facilities.medical * 0.12);
      if (rng.chance(injRisk)) {
        p.injury = rng.int(1, 4);
        if (c.id === st.clubId) {
          out.injuries.push(id);
          addNews(st, `Blessure : ${fullName(p)}`, `${fullName(p)} est indisponible pour ${p.injury} match${p.injury > 1 ? 's' : ''}.`, 'mauvaise');
        }
      }
    }
  }
  // Salaires du club du joueur.
  const wages = wageBill(st, me);
  st.balance -= wages;
  out.wages = wages;
  if (st.balance < 0) {
    st.board = clamp(st.board - 3, 0, 100);
    if (rng.chance(0.5)) addNews(st, 'Finances dans le rouge', 'Le président s\'inquiète : vendez des joueurs ou réduisez la masse salariale.', 'mauvaise');
  }
  generateOffers(st, rng);
  if (rng.chance(0.3)) aiSignings(st, rng);
}

/** Objectifs fixés par le président en début de saison. */
export function setObjectives(st: CareerState): void {
  const me = st.clubs[st.clubId]!;
  const d = me.division;
  const rank = clubsInDivision(st, d)
    .map((c) => c.squad.reduce((t, id) => t + overall(st.players[id]!), 0) / Math.max(1, c.squad.length))
    .sort((a, b) => b - a);
  const mine = me.squad.reduce((t, id) => t + overall(st.players[id]!), 0) / Math.max(1, me.squad.length);
  const expected = clamp(rank.findIndex((v) => v <= mine) + 1 || rank.length, 1, 8);
  const target = d === 0 ? Math.max(1, expected) : Math.min(expected, PROMOTED + 2);
  st.objectives = [
    { id: 'pos', label: d > 0 && target <= PROMOTED ? 'Monter en division supérieure' : `Finir dans le top ${target}`, kind: 'position', target, done: null },
    { id: 'cup', label: `${CUP_NAME} : atteindre les ${CUP_ROUND_NAMES[Math.min(4, 4 - d)]?.toLowerCase()}`, kind: 'cup', target: Math.min(5, 5 - d), done: null },
  ];
}

export interface SeasonReport {
  summary: SeasonSummary;
  promoted: boolean;
  relegated: boolean;
  champion: boolean;
  prize: number;
  objectives: Objective[];
  retired: string[];
  youth: string[];
  newAchievements: string[];
}

/** Clôture la saison : classements, montées/descentes, vieillissement, formation, nouvelle saison. */
export function endSeason(st: CareerState): SeasonReport {
  if (!st.seasonOver) throw new Error('La saison n\'est pas terminée');
  const me = st.clubs[st.clubId]!;
  return withRng(st, (rng) => {
    const tables = [0, 1, 2, 3].map((d) => standings(st, d));
    const myDiv = me.division;
    const myPos = positionOf(st, st.clubId);
    const myRow = tables[myDiv]!.find((r) => r.clubId === st.clubId)!;
    const cupReached = maxRound(st, 'cup');
    const starsReached = st.starsClubs.includes(st.clubId) ? maxRound(st, 'stars') : null;
    const scorers = Object.values(st.players).filter((p) => p.clubId && st.clubs[p.clubId]?.division === myDiv).sort((a, b) => b.season.goals - a.season.goals);
    const top = scorers[0];
    const summary: SeasonSummary = {
      season: st.season,
      division: myDiv,
      position: myPos,
      cupRound: cupReached.label,
      starsRound: starsReached ? starsReached.label : null,
      topScorer: top ? `${fullName(top)} (${st.clubs[top.clubId!]?.short})` : '—',
      topScorerGoals: top?.season.goals ?? 0,
      champion: st.clubs[tables[myDiv]![0]!.clubId]!.name,
      unbeaten: myRow.l === 0 && myRow.p > 0,
    };
    st.history.push(summary);

    // Objectifs.
    for (const o of st.objectives) {
      if (o.kind === 'position') o.done = myPos <= o.target;
      if (o.kind === 'cup') o.done = cupReached.round >= o.target;
    }
    const evaluated = st.objectives.map((o) => ({ ...o }));
    const okCount = st.objectives.filter((o) => o.done).length;
    st.board = clamp(st.board + (okCount === st.objectives.length ? 15 : okCount > 0 ? 3 : -15), 0, 100);

    const champion = myPos === 1;
    if (champion) st.trophies.push({ season: st.season, comp: 'league', division: myDiv, label: DIVISION_NAMES[myDiv]! });
    const prize = LEAGUE_PRIZE[myDiv]![myPos - 1] ?? 0;
    st.balance += prize;

    // Montées et descentes.
    const moves: [string, number][] = [];
    for (let d = 0; d < 4; d++) {
      const t = tables[d]!;
      if (d > 0) t.slice(0, PROMOTED).forEach((r) => moves.push([r.clubId, d - 1]));
      if (d < 3) t.slice(-RELEGATED).forEach((r) => moves.push([r.clubId, d + 1]));
    }
    // Réputation : +6 pour une montée, -6 pour une descente (comparaison avec l'ancienne division).
    for (const [id, d] of moves) {
      const c = st.clubs[id]!;
      c.reputation = clamp(c.reputation + (d < c.division ? 6 : -6), 10, 99);
      c.division = d;
    }
    const promoted = me.division < myDiv;
    const relegated = me.division > myDiv;
    if (promoted) st.trophies.push({ season: st.season, comp: 'promotion', division: me.division, label: `Montée en ${DIVISION_NAMES[me.division]}` });
    if (promoted) me.reputation = clamp(me.reputation + 8, 10, 99);

    // Vieillissement, retraites, contrats.
    const retired: string[] = [];
    for (const p of Object.values(st.players)) {
      if (p.clubId) p.career.push({ season: st.season, clubId: p.clubId, apps: p.season.apps, goals: p.season.goals });
      p.season = { apps: 0, goals: 0 };
      p.form = 0.6;
      if (agePlayer(p, rng)) {
        if (p.clubId === st.clubId) retired.push(fullName(p));
        const club = p.clubId ? st.clubs[p.clubId] : undefined;
        if (club) {
          club.squad = club.squad.filter((x) => x !== p.id);
          club.lineup = club.lineup.filter((x) => x !== p.id);
        }
        delete st.players[p.id];
        continue;
      }
      if (p.clubId) {
        p.contract--;
        if (p.contract <= 0) {
          if (p.clubId === st.clubId && me.squad.length <= 7) {
            p.contract = 1;
            addNews(st, `Prolongation d'urgence : ${fullName(p)}`, `Effectif trop court : ${fullName(p)} reste un an de plus.`, 'info');
          } else if (p.clubId === st.clubId) {
            addNews(st, `Fin de contrat : ${fullName(p)}`, `${fullName(p)} quitte le club, son contrat n'a pas été prolongé.`, 'mauvaise');
            me.squad = me.squad.filter((x) => x !== p.id);
            me.lineup = me.lineup.filter((x) => x !== p.id);
            p.clubId = null;
          } else {
            p.contract = rng.int(1, 3);
            p.wage = fairWage(p);
          }
        }
      }
    }
    // Agents libres trop vieux ou trop nombreux : on fait le ménage.
    const free = Object.values(st.players).filter((p) => !p.clubId && !p.star);
    free.sort((a, b) => overall(b) - overall(a)).slice(40).forEach((p) => delete st.players[p.id]);

    // Clubs IA : on complète les effectifs (jeunes générés au niveau de la division).
    for (const c of Object.values(st.clubs)) {
      if (c.id === st.clubId) continue;
      if (c.squad.length < 9) {
        const lvl = c.division >= 0 ? DIVISION_LEVEL[c.division]! : 79;
        const tmp: Club = { ...c, squad: [] };
        fillSquad(st, tmp, lvl - 2, rng);
        for (const id of tmp.squad) {
          if (c.squad.length >= 10) {
            delete st.players[id];
            continue;
          }
          st.players[id]!.clubId = c.id;
          st.players[id]!.age = rng.int(17, 22);
          c.squad.push(id);
        }
      }
      autoLineup(st, c);
    }

    // Centre de formation : deux jeunes chaque saison.
    const youth: string[] = [];
    for (let i = 0; i < 2 && me.squad.length < 14; i++) {
      const pos = rng.pick(['DEF', 'MID', 'ATT', 'ATT', 'MID', 'GK'] as const);
      const lvl = 34 + me.facilities.academy * 5 + (3 - Math.max(0, me.division)) * 2;
      const p = generatePlayer(rng, { id: newPlayerId(st), pos, level: lvl, age: rng.int(16, 17), clubId: me.id, number: 30 + i, potentialBonus: me.facilities.academy * 3 + 4 });
      p.contract = 3;
      st.players[p.id] = p;
      me.squad.push(p.id);
      youth.push(fullName(p));
    }
    if (me.lineup.length < 5) autoLineup(st, me);

    // Nouvelle saison.
    const d1 = standings(st, 0).map((r) => r.clubId);
    st.season++;
    st.totals.seasons++;
    st.balance += SPONSOR[me.division]!;
    st.starsClubs = pickStarsClubs(st, rng, tables[0]!.map((r) => r.clubId).filter((id) => st.clubs[id]!.division === 0).concat(d1).filter((v, i, a) => a.indexOf(v) === i));
    if (st.season - 2 < 7) spawnStar(st, st.season - 2, rng);
    st.seasonOver = false;
    scheduleSeason(st);
    setObjectives(st);
    const ending = me.squad.map((id) => st.players[id]!).filter((p) => p.contract === 1);
    if (ending.length) addNews(st, 'Contrats en fin de course', `Dernière année pour : ${ending.map(fullName).join(', ')}. Prolongez-les depuis l'effectif.`, 'info');
    addNews(st, `Saison ${st.season}`, `Le président attend : ${st.objectives.map((o) => o.label.toLowerCase()).join(' ; ')}. Sponsor : ${formatMoney(SPONSOR[me.division]!)}.`, 'info');
    const newAchievements = checkAchievements(st);
    return { summary, promoted, relegated, champion, prize, objectives: evaluated, retired, youth, newAchievements };
  });
}

function maxRound(st: CareerState, comp: 'cup' | 'stars'): { round: number; label: string } {
  const mine = st.fixtures.filter((f) => f.comp === comp && (f.home === st.clubId || f.away === st.clubId));
  if (mine.length === 0) return { round: 0, label: 'Non qualifié' };
  const last = mine.sort((a, b) => b.round - a.round)[0]!;
  const names = comp === 'cup' ? CUP_ROUND_NAMES : STARS_ROUND_NAMES;
  const won = fixtureWinner(last) === st.clubId;
  const total = comp === 'cup' ? CUP_ROUNDS : STARS_ROUNDS;
  if (won && last.round === total) return { round: total + 1, label: 'Vainqueur' };
  return { round: last.round, label: names[last.round - 1] ?? '' };
}
