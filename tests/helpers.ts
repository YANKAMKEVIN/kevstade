import type { MatchPlayerSetup, Role, TeamSetup } from '../src/match/types';

export function testTeam(id: string, level = 60, formation: TeamSetup['formation'] = '2-1-1'): TeamSetup {
  const roles: Role[] = ['GK', 'DEF', 'DEF', 'MID', 'ATT'];
  const players: MatchPlayerSetup[] = roles.map((role, i) => ({
    id: `${id}-${i}`,
    name: `${id} ${i}`,
    number: i + 1,
    role,
    stats: { speed: level, shot: level, pass: level, tackle: level, keeper: role === 'GK' ? level : 20, stamina: level },
    look: { skin: i % 5, hair: i % 4, hairStyle: i % 3 },
  }));
  return {
    id,
    name: id,
    short: id.slice(0, 3).toUpperCase(),
    kit: { primary: '#ffd400', secondary: '#0b1230', pattern: 'uni' },
    keeperKit: '#19d3c5',
    formation,
    mentality: 'equilibree',
    players,
    aiSkill: level / 100,
  };
}
