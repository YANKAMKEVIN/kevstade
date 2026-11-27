import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, checkAchievements } from '../src/career/achievements';
import { LEAGUE_ROUNDS, buildCalendar, fixtureWinner, roundRobin } from '../src/career/calendar';
import { FACILITY_COST, formatMoney, upgradeFacility } from '../src/career/finance';
import { MAX_SQUAD, MIN_SQUAD, askingPrice, buyPlayer, marketList, refusalReason, releasePlayer, renewContract, sellPlayer } from '../src/career/market';
import { awayKit, clubTeamSetup, kitClash } from '../src/career/matchSetup';
import { addNews, unreadCount } from '../src/career/news';
import { agePlayer, fairWage, generatePlayer, marketValue, overall, toMatchSetup, trainPlayer } from '../src/career/players';
import { quickSim, teamStrength } from '../src/career/quicksim';
import { currentEvent, endSeason, playEvent, setObjectives, userFixture } from '../src/career/season';
import { positionOf, standings } from '../src/career/table';
import { autoLineup, clubsInDivision, createCareer, myClub, slug } from '../src/career/world';
import { createRng } from '../src/core/rng';
import type { CareerState } from '../src/career/types';

const fresh = (seed = 11): CareerState => {
  const st = createCareer({ seed, managerName: 'Test', clubId: 'fc-quartier-nord' });
  setObjectives(st);
  return st;
};

function invariants(st: CareerState): void {
  for (let d = 0; d < 4; d++) expect(clubsInDivision(st, d)).toHaveLength(8);
  for (const c of Object.values(st.clubs)) {
    for (const id of c.squad) {
      expect(st.players[id], `${c.name} : joueur ${id}`).toBeDefined();
      expect(st.players[id]!.clubId).toBe(c.id);
    }
    expect(c.lineup.every((id) => c.squad.includes(id))).toBe(true);
    expect(new Set(c.squad).size).toBe(c.squad.length);
  }
  for (const p of Object.values(st.players)) {
    if (p.clubId) expect(st.clubs[p.clubId]!.squad).toContain(p.id);
    for (const v of Object.values(p.attrs)) expect(v).toBeGreaterThanOrEqual(10);
  }
}

describe('monde de départ', () => {
  it('40 clubs : 4 divisions de 8 et 8 clubs continentaux', () => {
    const st = fresh();
    expect(Object.keys(st.clubs)).toHaveLength(40);
    expect(Object.values(st.clubs).filter((c) => c.division < 0)).toHaveLength(8);
    invariants(st);
  });
  it('le club du joueur démarre en Division 4 avec 10 joueurs', () => {
    const st = fresh();
    expect(myClub(st).division).toBe(3);
    expect(myClub(st).squad).toHaveLength(10);
    expect(myClub(st).lineup).toHaveLength(5);
  });
  it('refuse un club de départ hors Division 4', () => {
    expect(() => createCareer({ seed: 1, managerName: 'x', clubId: 'olympique-brumeval' })).toThrow();
  });
  it('les divisions sont hiérarchisées en force', () => {
    const st = fresh();
    const avg = (d: number) => clubsInDivision(st, d).reduce((t, c) => t + teamStrength(st, c), 0) / 8;
    expect(avg(0)).toBeGreaterThan(avg(1));
    expect(avg(1)).toBeGreaterThan(avg(2));
    expect(avg(2)).toBeGreaterThan(avg(3));
  });
  it('slug supprime accents et espaces', () => {
    expect(slug('Étoile de Saint-Givre')).toBe('etoile-de-saint-givre');
  });
  it('une star prodige est sur le marché dès le départ', () => {
    const st = fresh();
    expect(Object.values(st.players).some((p) => p.star === 8 && !p.clubId)).toBe(true);
  });
});

describe('calendrier', () => {
  it('22 rendez-vous : 14 journées, 5 tours de coupe, 3 tours d\'Étoiles', () => {
    const cal = buildCalendar();
    expect(cal).toHaveLength(22);
    expect(cal.filter((e) => e.comp === 'league')).toHaveLength(LEAGUE_ROUNDS);
    expect(cal.filter((e) => e.comp === 'cup')).toHaveLength(5);
    expect(cal.filter((e) => e.comp === 'stars')).toHaveLength(3);
  });
  it('aller-retour : chaque paire se rencontre deux fois, une fois à domicile chacune', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const rounds = roundRobin(ids, createRng(3));
    expect(rounds).toHaveLength(14);
    const seen = new Map<string, number>();
    for (const r of rounds) {
      const teams = r.flat();
      expect(new Set(teams).size).toBe(8);
      for (const [h, a] of r) seen.set(`${h}>${a}`, (seen.get(`${h}>${a}`) ?? 0) + 1);
    }
    expect(seen.size).toBe(56);
    for (const v of seen.values()) expect(v).toBe(1);
  });
  it('roundRobin refuse un nombre impair', () => {
    expect(() => roundRobin(['a', 'b', 'c'], createRng(1))).toThrow();
  });
});

describe('joueurs', () => {
  it('note globale et valeur cohérentes', () => {
    const r = createRng(4);
    const weak = generatePlayer(r, { id: 'a', pos: 'ATT', level: 40, age: 25, clubId: null, number: 9 });
    const strong = generatePlayer(r, { id: 'b', pos: 'ATT', level: 80, age: 25, clubId: null, number: 9 });
    expect(overall(strong)).toBeGreaterThan(overall(weak) + 25);
    expect(marketValue(strong)).toBeGreaterThan(marketValue(weak) * 10);
    expect(fairWage(strong)).toBeGreaterThan(fairWage(weak));
    expect(strong.potential).toBeGreaterThanOrEqual(overall(strong));
  });
  it('un jeune progresse à l\'entraînement, un vétéran décline avec l\'âge', () => {
    const r = createRng(9);
    const kid = generatePlayer(r, { id: 'k', pos: 'MID', level: 40, age: 17, clubId: 'x', number: 8, potentialBonus: 20 });
    const before = overall(kid);
    for (let i = 0; i < 60; i++) trainPlayer(kid, 'technique', 3, true, r);
    expect(overall(kid)).toBeGreaterThan(before);
    const old = generatePlayer(r, { id: 'o', pos: 'DEF', level: 70, age: 33, clubId: 'x', number: 4 });
    const ov = overall(old);
    agePlayer(old, r);
    agePlayer(old, r);
    expect(overall(old)).toBeLessThanOrEqual(ov);
  });
  it('le repos ne fait pas progresser mais améliore la forme', () => {
    const r = createRng(2);
    const p = generatePlayer(r, { id: 'p', pos: 'ATT', level: 50, age: 18, clubId: 'x', number: 9 });
    p.form = 0.5;
    expect(trainPlayer(p, 'repos', 5, false, r)).toBe(0);
    expect(p.form).toBeGreaterThan(0.5);
  });
  it('toMatchSetup reporte les caractéristiques', () => {
    const r = createRng(2);
    const p = generatePlayer(r, { id: 'p', pos: 'GK', level: 60, age: 25, clubId: 'x', number: 1 });
    const m = toMatchSetup(p);
    expect(m.role).toBe('GK');
    expect(m.stats.keeper).toBeGreaterThan(40);
  });
});

describe('matchs simulés et classement', () => {
  it('quickSim favorise le plus fort et gère les tirs au but', () => {
    const st = fresh();
    const strong = clubsInDivision(st, 0)[0]!;
    const weak = clubsInDivision(st, 3)[0]!;
    const r = createRng(1);
    let w = 0;
    for (let i = 0; i < 200; i++) {
      const res = quickSim(st, strong, weak, true, r);
      if (res.hg === res.ag) expect(res.pens).toBeDefined();
      if (res.hg > res.ag || (res.pens && res.pens[0] > res.pens[1])) w++;
      expect(res.scorers).toHaveLength(res.hg + res.ag);
    }
    expect(w).toBeGreaterThan(160);
  });
  it('le classement compte victoires, nuls et défaites', () => {
    const st = fresh();
    playEvent(st);
    for (let d = 0; d < 4; d++) {
      const t = standings(st, d);
      expect(t).toHaveLength(8);
      expect(t.reduce((s, r) => s + r.p, 0)).toBe(8);
      for (let i = 1; i < t.length; i++) expect(t[i - 1]!.pts).toBeGreaterThanOrEqual(t[i]!.pts);
    }
    expect(positionOf(st, st.clubId)).toBeGreaterThan(0);
  });
  it('fixtureWinner tient compte des tirs au but', () => {
    const f = { played: true, hg: 1, ag: 1, home: 'a', away: 'b', pens: [4, 3] } as Parameters<typeof fixtureWinner>[0];
    expect(fixtureWinner(f)).toBe('a');
  });
});

describe('saison complète', () => {
  it('joue 22 rendez-vous puis clôture : montées, descentes, vieillissement, formation', () => {
    const st = fresh(21);
    const ages = new Map(Object.values(st.players).map((p) => [p.id, p.age]));
    let n = 0;
    while (!st.seasonOver) {
      const ev = currentEvent(st)!;
      const out = playEvent(st);
      expect(out.event).toEqual(ev);
      n++;
    }
    expect(n).toBe(22);
    expect(() => playEvent(st)).toThrow();
    // Les coupes sont allées au bout.
    expect(st.fixtures.filter((f) => f.comp === 'cup' && f.round === 5)).toHaveLength(1);
    expect(st.fixtures.filter((f) => f.comp === 'stars' && f.round === 3)).toHaveLength(1);
    expect(st.fixtures.every((f) => f.played)).toBe(true);
    const d4 = standings(st, 3).slice(0, 2).map((r) => r.clubId);
    const d1last = standings(st, 0).slice(-2).map((r) => r.clubId);
    const report = endSeason(st);
    expect(st.season).toBe(2);
    expect(st.seasonOver).toBe(false);
    for (const id of d4) expect(st.clubs[id]!.division).toBe(2);
    for (const id of d1last) expect(st.clubs[id]!.division).toBe(1);
    expect(report.summary.season).toBe(1);
    expect(report.objectives.every((o) => o.done !== null)).toBe(true);
    expect(st.history).toHaveLength(1);
    const survivor = Object.values(st.players).find((p) => ages.has(p.id))!;
    expect(survivor.age).toBe(ages.get(survivor.id)! + 1);
    expect(report.youth.length).toBeGreaterThan(0);
    invariants(st);
    expect(st.fixtures.every((f) => !f.played)).toBe(true);
  });
  it('enchaîne 8 saisons sans casser le monde ni exploser la sauvegarde', () => {
    const st = fresh(33);
    for (let s = 0; s < 8; s++) {
      while (!st.seasonOver) playEvent(st);
      endSeason(st);
      invariants(st);
      expect(myClub(st).squad.length).toBeGreaterThanOrEqual(MIN_SQUAD);
    }
    expect(st.season).toBe(9);
    expect(st.history).toHaveLength(8);
    expect(JSON.stringify(st).length).toBeLessThan(1_500_000);
    // Les stars apparaissent au fil des saisons.
    expect(Object.values(st.players).filter((p) => p.star).length).toBeGreaterThan(3);
  });
  it('le match en direct est pris en compte à la place de la simulation', () => {
    const st = fresh(5);
    const f = userFixture(st)!;
    const mine = myClub(st);
    const scorer = mine.lineup[4]!;
    const out = playEvent(st, { hg: f.home === st.clubId ? 3 : 0, ag: f.home === st.clubId ? 0 : 3, scorers: [1, 2, 3].map((m) => ({ playerId: scorer, clubId: st.clubId, minute: m })), eclairGoals: 2 });
    expect(out.userFixture).toBe(f);
    expect(st.totals.won).toBe(1);
    expect(st.totals.eclairGoals).toBe(2);
    expect(st.players[scorer]!.season.goals).toBe(3);
    expect(st.achievements).toContain('eclair');
  });
});

describe('mercato et finances', () => {
  it('acheter un agent libre accessible', () => {
    const st = fresh();
    st.balance = 10_000_000;
    const target = marketList(st).find((e) => !e.from && !refusalReason(st, e.player))!;
    expect(target).toBeDefined();
    const before = st.balance;
    expect(buyPlayer(st, target.player.id).ok).toBe(true);
    expect(myClub(st).squad).toContain(target.player.id);
    expect(st.balance).toBe(before - target.price);
    expect(target.player.contract).toBe(3);
  });
  it('les grands joueurs refusent les petites divisions', () => {
    const st = fresh();
    st.balance = 1e9;
    const star = Object.values(st.players).find((p) => p.star)!;
    expect(refusalReason(st, star)).toBeTruthy();
    expect(buyPlayer(st, star.id).ok).toBe(false);
  });
  it('refuse l\'achat sans fonds ou avec un effectif complet', () => {
    const st = fresh();
    st.balance = 0;
    const cheap = marketList(st).find((e) => !refusalReason(st, e.player))!;
    expect(buyPlayer(st, cheap.player.id).reason).toMatch(/Fonds/);
    st.balance = 1e9;
    while (myClub(st).squad.length < MAX_SQUAD) myClub(st).squad.push(myClub(st).squad[0]!);
    expect(buyPlayer(st, cheap.player.id).reason).toMatch(/complet/);
  });
  it('vendre, libérer, prolonger', () => {
    const st = fresh();
    st.balance = 1_000_000;
    const me = myClub(st);
    const p = st.players[me.squad[3]!]!;
    const buyer = clubsInDivision(st, 2)[0]!;
    expect(sellPlayer(st, p.id, buyer.id, 50_000).ok).toBe(true);
    expect(buyer.squad).toContain(p.id);
    expect(st.balance).toBe(1_050_000);
    const q = st.players[me.squad[2]!]!;
    expect(releasePlayer(st, q.id).ok).toBe(true);
    expect(q.clubId).toBeNull();
    const r = st.players[me.squad[0]!]!;
    r.contract = 1;
    expect(renewContract(st, r.id).ok).toBe(true);
    expect(r.contract).toBe(3);
    while (me.squad.length > MIN_SQUAD) me.squad.pop();
    expect(releasePlayer(st, me.squad[1]!).ok).toBe(false);
  });
  it('un joueur listé coûte moins cher qu\'un joueur non listé', () => {
    const st = fresh();
    const p = Object.values(st.players).find((x) => x.clubId && x.clubId !== st.clubId)!;
    p.listed = false;
    const a = askingPrice(st, p);
    p.listed = true;
    expect(askingPrice(st, p)).toBeLessThan(a);
  });
  it('améliorer une infrastructure coûte et a un plafond', () => {
    const st = fresh();
    st.balance = 100_000_000;
    const lvl = myClub(st).facilities.training;
    expect(upgradeFacility(st, 'training').ok).toBe(true);
    expect(myClub(st).facilities.training).toBe(lvl + 1);
    expect(st.balance).toBe(100_000_000 - FACILITY_COST[lvl]!);
    while (upgradeFacility(st, 'training').ok);
    expect(upgradeFacility(st, 'training').reason).toMatch(/maximal/);
    st.balance = 0;
    expect(upgradeFacility(st, 'academy').reason).toMatch(/Fonds/);
  });
  it('formatMoney', () => {
    expect(formatMoney(1_500_000)).toBe('1,5 M₵');
    expect(formatMoney(45_000)).toBe('45 k₵');
    expect(formatMoney(-2000)).toBe('−2 k₵');
    expect(formatMoney(300)).toBe('300 ₵');
  });
});

describe('divers', () => {
  it('composition automatique : 5 titulaires valides et non blessés', () => {
    const st = fresh();
    const me = myClub(st);
    st.players[me.lineup[1]!]!.injury = 3;
    autoLineup(st, me);
    expect(me.lineup).toHaveLength(5);
    expect(me.lineup.every((id) => st.players[id]!.injury === 0)).toBe(true);
  });
  it('équipe de match et maillots alternatifs', () => {
    const st = fresh();
    const me = myClub(st);
    const setup = clubTeamSetup(st, me);
    expect(setup.players).toHaveLength(5);
    expect(setup.players[0]!.role).toBe('GK');
    expect(kitClash(me, me)).toBe(true);
    const alt = awayKit(setup, true, me.kit.primary);
    expect(alt.kit.primary).not.toBe(me.kit.primary);
  });
  it('messages et succès', () => {
    const st = fresh();
    addNews(st, 'a', 'b');
    expect(unreadCount(st)).toBeGreaterThan(0);
    for (let i = 0; i < 80; i++) addNews(st, 't', 'b');
    expect(st.news.length).toBeLessThanOrEqual(60);
    expect(checkAchievements(st)).toEqual([]);
    st.totals.played = 1;
    expect(checkAchievements(st)).toContain('premier-match');
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
  });
});
