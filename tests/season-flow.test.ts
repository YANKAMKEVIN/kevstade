import { describe, expect, it } from 'vitest';
import { CUP_ROUNDS, LEAGUE_ROUNDS, STARS_ROUNDS, fixtureWinner } from '../src/career/calendar';
import { endSeason, eventFixtures, playEvent, setObjectives, userFixture } from '../src/career/season';
import { PROMOTED, RELEGATED, positionOf, standings } from '../src/career/table';
import { clubsInDivision, createCareer, myClub } from '../src/career/world';
import { decode, encode, newSave } from '../src/save/save';
import type { CareerState } from '../src/career/types';

const fresh = (seed: number): CareerState => {
  const st = createCareer({ seed, managerName: 'Bot', clubId: 'fc-quartier-nord' });
  setObjectives(st);
  return st;
};

/** Cohérence du monde à tout moment de la saison. */
function worldInvariants(st: CareerState): void {
  for (let d = 0; d < 4; d++) expect(clubsInDivision(st, d)).toHaveLength(8);
  for (const c of Object.values(st.clubs)) {
    expect(c.squad.length).toBeGreaterThanOrEqual(5);
    for (const id of c.squad) expect(st.players[id]?.clubId).toBe(c.id);
    expect(c.lineup.every((id) => c.squad.includes(id))).toBe(true);
    expect(new Set(c.squad).size).toBe(c.squad.length);
  }
  for (const p of Object.values(st.players)) {
    if (p.clubId) expect(st.clubs[p.clubId]!.squad).toContain(p.id);
    expect(p.injury).toBeGreaterThanOrEqual(0);
    expect(p.form).toBeGreaterThanOrEqual(0.1);
    expect(p.form).toBeLessThanOrEqual(1);
    for (const v of Object.values(p.attrs)) {
      expect(v).toBeGreaterThanOrEqual(10);
      expect(v).toBeLessThanOrEqual(99);
    }
  }
  expect(st.board).toBeGreaterThanOrEqual(0);
  expect(st.board).toBeLessThanOrEqual(100);
  expect(Number.isFinite(st.balance)).toBe(true);
}

/** Joue une saison complète (matchs simulés), en vérifiant le monde après chaque rendez-vous. */
function playSeason(st: CareerState): { userMatches: number } {
  let userMatches = 0;
  let guard = 0;
  while (!st.seasonOver && guard++ < 40) {
    if (userFixture(st)) userMatches++;
    const ev = st.calendar[st.eventIndex]!;
    const out = playEvent(st);
    expect(out.event).toEqual(ev);
    expect(eventFixtures(st, ev).every((f) => f.played)).toBe(true);
    worldInvariants(st);
  }
  return { userMatches };
}

describe('saison entière de carrière en headless', () => {
  it('22 rendez-vous joués, tous les matchs disputés, classements cohérents', () => {
    const st = fresh(101);
    const { userMatches } = playSeason(st);
    expect(st.seasonOver).toBe(true);
    expect(st.eventIndex).toBe(st.calendar.length);
    expect(st.fixtures.every((f) => f.played)).toBe(true);
    // Le club du joueur dispute au moins ses 14 journées + son 1er tour de coupe.
    expect(userMatches).toBeGreaterThanOrEqual(LEAGUE_ROUNDS + 1);
    expect(st.totals.played).toBe(userMatches);
    expect(st.totals.won + st.totals.drawn + st.totals.lost).toBe(st.totals.played);

    for (let d = 0; d < 4; d++) {
      const table = standings(st, d);
      expect(table).toHaveLength(8);
      let pts = 0;
      let draws = 0;
      let gf = 0;
      let ga = 0;
      for (const r of table) {
        expect(r.p).toBe(LEAGUE_ROUNDS);
        expect(r.w + r.d + r.l).toBe(r.p);
        expect(r.pts).toBe(r.w * 3 + r.d);
        expect(r.form.length).toBeLessThanOrEqual(5);
        pts += r.pts;
        draws += r.d;
        gf += r.gf;
        ga += r.ga;
      }
      expect(gf).toBe(ga);
      // 56 matchs : 3 points par match décisif, 2 par nul.
      expect(pts).toBe(56 * 3 - draws / 2);
      for (let i = 1; i < table.length; i++) expect(table[i - 1]!.pts).toBeGreaterThanOrEqual(table[i]!.pts);
    }
  });

  it('coupes : tableau qui se réduit de moitié à chaque tour, un seul vainqueur', () => {
    const st = fresh(102);
    playSeason(st);
    const cupSizes = Array.from({ length: CUP_ROUNDS }, (_, r) => st.fixtures.filter((f) => f.comp === 'cup' && f.round === r + 1).length);
    expect(cupSizes).toEqual([16, 8, 4, 2, 1]);
    const starsSizes = Array.from({ length: STARS_ROUNDS }, (_, r) => st.fixtures.filter((f) => f.comp === 'stars' && f.round === r + 1).length);
    expect(starsSizes).toEqual([4, 2, 1]);
    for (const f of st.fixtures.filter((x) => x.comp !== 'league')) expect(fixtureWinner(f)).not.toBeNull();
    // Chaque qualifié du tour suivant a gagné au tour précédent.
    for (let r = 2; r <= CUP_ROUNDS; r++) {
      const prevWinners = st.fixtures.filter((f) => f.comp === 'cup' && f.round === r - 1).map(fixtureWinner);
      for (const f of st.fixtures.filter((x) => x.comp === 'cup' && x.round === r)) {
        expect(prevWinners).toContain(f.home);
        expect(prevWinners).toContain(f.away);
      }
    }
  });

  it('les buteurs de chaque match appartiennent aux clubs en présence', () => {
    const st = fresh(103);
    playSeason(st);
    for (const f of st.fixtures) {
      const home = f.scorers.filter((s) => s.clubId === f.home).length;
      const away = f.scorers.filter((s) => s.clubId === f.away).length;
      expect(home + away).toBe(f.scorers.length);
      expect(home).toBeLessThanOrEqual(f.hg);
      expect(away).toBeLessThanOrEqual(f.ag);
    }
  });

  it('bilan : montées et descentes exactes, réputations dans le bon sens', () => {
    const st = fresh(104);
    playSeason(st);
    const tables = [0, 1, 2, 3].map((d) => standings(st, d).map((r) => r.clubId));
    const repBefore = Object.fromEntries(Object.values(st.clubs).map((c) => [c.id, c.reputation]));
    const report = endSeason(st);
    for (let d = 0; d < 4; d++) {
      if (d > 0) for (const id of tables[d]!.slice(0, PROMOTED)) {
        expect(st.clubs[id]!.division).toBe(d - 1);
        expect(st.clubs[id]!.reputation).toBeGreaterThanOrEqual(Math.min(99, repBefore[id]!));
      }
      if (d < 3) for (const id of tables[d]!.slice(-RELEGATED)) {
        expect(st.clubs[id]!.division).toBe(d + 1);
        // Une descente ne fait jamais gagner de réputation (bug corrigé : D1→D2 et D2→D3 donnaient +6).
        expect(st.clubs[id]!.reputation).toBeLessThanOrEqual(repBefore[id]!);
      }
      for (const id of tables[d]!.slice(PROMOTED, 8 - RELEGATED)) expect(st.clubs[id]!.division).toBe(d);
    }
    expect(report.summary.season).toBe(1);
    expect(report.objectives.every((o) => o.done !== null)).toBe(true);
    expect(st.history).toHaveLength(1);
  });

  it('nouvelle saison : calendrier neuf, compteurs remis à zéro, joueurs vieillis', () => {
    const st = fresh(105);
    playSeason(st);
    const someone = myClub(st).squad.map((id) => st.players[id]!).find((p) => p.age < 30)!;
    const age = someone.age;
    const seasonsBefore = st.totals.seasons;
    endSeason(st);
    expect(st.season).toBe(2);
    expect(st.totals.seasons).toBe(seasonsBefore + 1);
    expect(st.seasonOver).toBe(false);
    expect(st.eventIndex).toBe(0);
    expect(st.fixtures.every((f) => !f.played)).toBe(true);
    expect(st.fixtures.filter((f) => f.comp === 'league')).toHaveLength(4 * 56);
    if (st.players[someone.id]) {
      expect(st.players[someone.id]!.age).toBe(age + 1);
      expect(st.players[someone.id]!.season).toEqual({ apps: 0, goals: 0 });
    }
    expect(st.objectives.length).toBeGreaterThanOrEqual(2);
    expect(st.starsClubs).toHaveLength(8);
    expect(new Set(st.starsClubs).size).toBe(8);
    worldInvariants(st);
  });

  it('jouer après la fin de saison est refusé, clôturer avant aussi', () => {
    const st = fresh(106);
    expect(() => endSeason(st)).toThrow(/pas terminée/);
    playSeason(st);
    expect(() => playEvent(st)).toThrow(/terminée/);
  });

  it('trois saisons enchaînées restent cohérentes, sauvegardables et déterministes', () => {
    const run = (): CareerState => {
      const st = fresh(107);
      for (let s = 0; s < 3; s++) {
        playSeason(st);
        endSeason(st);
        const back = decode(encode(newSave(st)));
        expect(back.career.season).toBe(st.season);
      }
      return st;
    };
    const a = run();
    const b = run();
    expect(a.season).toBe(4);
    expect(a.history).toHaveLength(3);
    expect(a.history.map((h) => h.position)).toEqual(b.history.map((h) => h.position));
    expect(a.balance).toBe(b.balance);
    expect(positionOf(a, a.clubId)).toBeGreaterThanOrEqual(1);
  });
});
