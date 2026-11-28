import { describe, expect, it } from 'vitest';
import { awayKit, clubTeamSetup, kitClash } from '../src/career/matchSetup';
import { currentEvent, playEvent, setObjectives, userFixture } from '../src/career/season';
import { standings } from '../src/career/table';
import { createCareer, myClub } from '../src/career/world';
import { createMatch, simulateFull, stepMatch } from '../src/match/engine';
import { FORMATION_IDS } from '../src/match/geometry';
import type { MatchState, PadInput } from '../src/match/types';
import { toLiveResult } from '../src/ui/screens/matchday';
import { testTeam } from './helpers';

/**
 * Garde-fou des optimisations du moteur : une saison complète jouée avec le vrai moteur
 * (une partie des matchs avec une manette scriptée, pour couvrir le pilotage humain)
 * doit donner exactement le même résultat, au bit près, qu'avant la suppression des
 * allocations par image. Les empreintes ci-dessous ont été relevées sur le moteur
 * d'origine : si elles changent, c'est que le comportement du match a changé.
 */

/** FNV-1a 32 bits incrémental. */
class Hash {
  h = 0x811c9dc5;
  str(s: string): void {
    for (let i = 0; i < s.length; i++) {
      this.h ^= s.charCodeAt(i);
      this.h = Math.imul(this.h, 0x01000193);
    }
  }
  num(n: number): void {
    this.str(n.toString(36));
    this.str('|');
  }
  hex(): string {
    return (this.h >>> 0).toString(16).padStart(8, '0');
  }
}

/** Manette scriptée, fonction pure du numéro d'image : directions, sprints, passes, tirs, lobs. */
function scriptedPad(tick: number, out: PadInput): PadInput {
  const phase = Math.floor(tick / 45) % 8;
  const ang = (phase * Math.PI) / 4;
  out.mx = Math.cos(ang);
  out.my = Math.sin(ang) * 0.8;
  out.sprint = tick % 240 < 90;
  out.pass = tick % 97 < 3;
  out.lob = tick % 211 < 2;
  // Tir : maintenu 25 images toutes les 150 (charge puis relâche).
  out.shoot = tick % 150 >= 120 && tick % 150 < 145;
  return out;
}

function hashMatch(h: Hash, s: MatchState): void {
  h.num(s.score[0]);
  h.num(s.score[1]);
  h.num(s.tick);
  h.num(s.rngState);
  h.num(s.controlled);
  for (const st of s.stats) for (const v of Object.values(st)) h.num(v);
  for (const g of s.goals) h.str(`${g.side}:${g.scorer}:${g.minute}:${g.eclair}`);
  if (s.shootout) h.str(`tab${s.shootout[0]}-${s.shootout[1]}`);
  for (const p of s.players) {
    h.num(p.pos.x);
    h.num(p.pos.y);
    h.num(p.energy);
    h.num(p.facing);
  }
}

interface SeasonPrint {
  matches: number;
  scripted: number;
  /** Empreinte de tous les états finaux de match. */
  finals: string;
  /** Empreinte du flux d'événements image par image et des positions toutes les 30 images. */
  stream: string;
  /** Empreinte des résultats et classements de la saison. */
  season: string;
}

function playSeason(seed: number, clubId: string): SeasonPrint {
  const c = createCareer({ seed, managerName: 'Golden', clubId });
  setObjectives(c);
  const finals = new Hash();
  const stream = new Hash();
  const pad: PadInput = { mx: 0, my: 0, shoot: false, pass: false, lob: false, sprint: false };
  let matches = 0;
  let scripted = 0;
  while (!c.seasonOver) {
    const f = userFixture(c);
    if (!currentEvent(c)) break;
    if (!f) {
      playEvent(c);
      continue;
    }
    const me = myClub(c);
    const opp = c.clubs[f.home === c.clubId ? f.away : f.home]!;
    const human = matches % 2 === 0;
    const s = createMatch(clubTeamSetup(c, me), awayKit(clubTeamSetup(c, opp), kitClash(me, opp), me.kit.primary), {
      halfSeconds: 30,
      seed: seed * 31 + matches,
      humanSide: 0,
      knockout: f.comp !== 'league',
    });
    let n = 0;
    while (s.phase !== 'fulltime' && n++ < 400000) {
      stepMatch(s, human ? scriptedPad(s.tick, pad) : null);
      for (const e of s.events) stream.str(JSON.stringify(e));
      if (s.tick % 30 === 0) {
        stream.num(s.ball.pos.x);
        stream.num(s.ball.pos.y);
        stream.num(s.ball.z);
        for (const p of s.players) {
          stream.num(p.pos.x);
          stream.num(p.target.x);
          stream.num(p.target.y);
        }
      }
    }
    hashMatch(finals, s);
    playEvent(c, toLiveResult(c, f, s));
    matches++;
    if (human) scripted++;
  }
  const season = new Hash();
  for (const fx of c.fixtures) season.str(`${fx.home}-${fx.away}:${fx.hg ?? '_'}-${fx.ag ?? '_'}${fx.pens ? `p${fx.pens.join('-')}` : ''}`);
  for (let d = 0; d < 4; d++) for (const r of standings(c, d)) season.str(`${r.clubId}:${r.pts}:${r.gf}:${r.ga}`);
  return { matches, scripted, finals: finals.hex(), stream: stream.hex(), season: season.hex() };
}

describe('empreinte de simulation (moteur sans allocation par image)', () => {
  it('une saison simulée donne exactement le même résultat qu’avec le moteur d’origine', () => {
    const p = playSeason(4242, 'fc-quartier-nord');
    expect(p.matches).toBeGreaterThanOrEqual(14);
    expect(p.scripted).toBeGreaterThan(0);
    expect(p).toEqual(GOLDEN);
  });

  it('matchs à élimination IA contre IA (prolongation, tirs au but) : même empreinte', () => {
    const h = new Hash();
    for (let i = 0; i < 12; i++) {
      const s = createMatch(testTeam('A', 50 + i * 3, FORMATION_IDS[i % 4]), testTeam('B', 62, FORMATION_IDS[(i + 1) % 4]), {
        halfSeconds: 20,
        seed: 900 + i,
        humanSide: i % 3 === 0 ? 1 : null,
        knockout: true,
      });
      simulateFull(s);
      hashMatch(h, s);
    }
    expect(h.hex()).toBe(GOLDEN_KO);
  });
});

const GOLDEN: SeasonPrint = { matches: 15, scripted: 8, finals: '050db5fd', stream: 'eff4b950', season: '91b11a33' };
const GOLDEN_KO = '998b9c4c';
