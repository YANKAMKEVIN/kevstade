import { HALF_L, PITCH } from './constants';
import type { Formation, Role, Side } from './types';
import type { V2 } from '../core/vec';

/** Le camp 0 attaque toujours vers +x, le camp 1 vers -x. */
export const attackDir = (side: Side): 1 | -1 => (side === 0 ? 1 : -1);
/**
 * Centres des buts, partagés : ces fonctions sont appelées plusieurs fois par image.
 * En lecture seule par le typage (pas d'Object.freeze, qui ralentirait toutes les écritures
 * de positions { x, y } dans V8).
 */
const GOAL_CENTERS: readonly [Readonly<V2>, Readonly<V2>] = [{ x: -HALF_L, y: 0 }, { x: HALF_L, y: 0 }];
/** But défendu par le camp (objet partagé en lecture seule). */
export const ownGoal = (side: Side): Readonly<V2> => GOAL_CENTERS[side === 0 ? 0 : 1];
/** But attaqué par le camp (objet partagé en lecture seule). */
export const oppGoal = (side: Side): Readonly<V2> => GOAL_CENTERS[side === 0 ? 1 : 0];
export const other = (side: Side): Side => (side === 0 ? 1 : 0);

/** Positions de base (x : -1 = notre but, +1 = but adverse ; y : -1..1). */
export const FORMATIONS: Record<Formation, { roles: Role[]; spots: V2[] }> = {
  '2-1-1': {
    roles: ['GK', 'DEF', 'DEF', 'MID', 'ATT'],
    spots: [
      { x: -0.94, y: 0 },
      { x: -0.55, y: -0.42 },
      { x: -0.55, y: 0.42 },
      { x: -0.12, y: 0 },
      { x: 0.32, y: 0.05 },
    ],
  },
  '1-2-1': {
    roles: ['GK', 'DEF', 'MID', 'MID', 'ATT'],
    spots: [
      { x: -0.94, y: 0 },
      { x: -0.58, y: 0 },
      { x: -0.18, y: -0.5 },
      { x: -0.18, y: 0.5 },
      { x: 0.32, y: 0 },
    ],
  },
  '1-1-2': {
    roles: ['GK', 'DEF', 'MID', 'ATT', 'ATT'],
    spots: [
      { x: -0.94, y: 0 },
      { x: -0.56, y: 0 },
      { x: -0.2, y: 0 },
      { x: 0.28, y: -0.4 },
      { x: 0.28, y: 0.4 },
    ],
  },
  '2-2': {
    roles: ['GK', 'DEF', 'DEF', 'ATT', 'ATT'],
    spots: [
      { x: -0.94, y: 0 },
      { x: -0.5, y: -0.38 },
      { x: -0.5, y: 0.38 },
      { x: 0.18, y: -0.38 },
      { x: 0.18, y: 0.38 },
    ],
  },
};

export const FORMATION_IDS = Object.keys(FORMATIONS) as Formation[];

/** Convertit une position de formation en coordonnées du terrain pour un camp. */
export function spotToWorld(spot: V2, side: Side): V2 {
  const d = attackDir(side);
  return { x: spot.x * HALF_L * d, y: spot.y * (PITCH.width / 2) * d };
}

/** Le ballon est-il dans la surface du camp donné ? */
export function inBox(p: V2, side: Side): boolean {
  const g = ownGoal(side);
  return Math.abs(p.x - g.x) < PITCH.boxDepth && Math.abs(p.y) < PITCH.boxWidth / 2;
}
