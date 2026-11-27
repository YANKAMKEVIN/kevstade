import { describe, expect, it } from 'vitest';
import { clubTeamSetup, awayKit, kitClash } from '../src/career/matchSetup';
import { buyPlayer, marketList, refusalReason } from '../src/career/market';
import { currentEvent, endSeason, playEvent, setObjectives, userFixture } from '../src/career/season';
import { createCareer, myClub } from '../src/career/world';
import { createMatch, simulateFull } from '../src/match/engine';
import { SaveStore, memoryStorage, newSave } from '../src/save/save';
import { toLiveResult } from '../src/ui/screens/matchday';

/**
 * Parcours complet simulé : le bot gère une carrière sur deux saisons. Tous les matchs
 * du club sont joués par le vrai moteur (IA aux commandes des deux camps), le reste est
 * simulé ; la sauvegarde est écrite et relue après chaque rendez-vous.
 */
describe('parcours complet du bot', () => {
  it('deux saisons jouées avec le vrai moteur, sauvegarde relue à chaque étape', () => {
    const st0 = createCareer({ seed: 2026, managerName: 'Bot', clubId: 'fc-quartier-nord' });
    setObjectives(st0);
    const store = new SaveStore(memoryStorage());
    let save = newSave(st0);
    store.write(0, save);
    let live = 0;
    for (let season = 0; season < 2; season++) {
      // Mercato : le bot recrute le meilleur agent libre abordable.
      const st = save.career;
      st.balance += 200_000;
      const target = marketList(st).find((e) => !refusalReason(st, e.player) && e.price <= st.balance);
      if (target) expect(buyPlayer(st, target.player.id).ok).toBe(true);
      while (!save.career.seasonOver) {
        const c = save.career;
        const ev = currentEvent(c)!;
        const f = userFixture(c);
        if (f) {
          const me = myClub(c);
          const opp = c.clubs[f.home === c.clubId ? f.away : f.home]!;
          const s = createMatch(clubTeamSetup(c, me), awayKit(clubTeamSetup(c, opp), kitClash(me, opp), me.kit.primary), {
            halfSeconds: 25,
            seed: live + 1,
            humanSide: 0,
            knockout: f.comp !== 'league',
          });
          simulateFull(s);
          const res = toLiveResult(c, f, s);
          playEvent(c, res);
          expect(f.played).toBe(true);
          expect(f.hg + f.ag).toBe(s.score[0] + s.score[1]);
          if (f.comp !== 'league') expect(f.hg !== f.ag || !!f.pens).toBe(true);
          live++;
        } else {
          playEvent(c);
        }
        expect(c.calendar.indexOf(ev)).toBe(c.eventIndex - 1);
        store.write(0, save);
        save = store.read(0).data!;
      }
      const report = endSeason(save.career);
      expect(report.summary.position).toBeGreaterThan(0);
      store.write(0, save);
      save = store.read(0).data!;
    }
    expect(live).toBeGreaterThanOrEqual(28);
    expect(save.career.season).toBe(3);
    expect(save.career.totals.played).toBe(live);
    expect(save.career.history).toHaveLength(2);
    expect(save.career.achievements).toContain('premier-match');
  });
});
