import { clamp, hypot, type V2 } from '../core/vec';
import { PHYS } from './constants';
import { choosePassTarget, owner, passTo, shoot, startTackle } from './actions';
import type { MatchPlayer, MatchState, PadInput } from './types';

/**
 * Pilotage du joueur contrôlé par l'humain.
 * Avec le ballon : passe (appui), lob/passe en profondeur (appui), tir (maintenir puis relâcher).
 * Sans ballon : tir = tacle glissé, passe = changer de joueur (géré par autoSwitch).
 * Renvoie vrai si le joueur sprinte.
 */
/** Direction du stick, réutilisée à chaque image (aucune allocation dans la boucle). */
const dir: V2 = { x: 0, y: 0 };

export function humanControl(s: MatchState, p: MatchPlayer, pad: PadInput, dt: number): boolean {
  const prev = s.prevInput;
  const mag = hypot(pad.mx, pad.my);
  dir.x = mag > 0.15 ? pad.mx / Math.max(1, mag) : 0;
  dir.y = mag > 0.15 ? pad.my / Math.max(1, mag) : 0;
  const hasBall = owner(s)?.idx === p.idx;

  if (p.action === 'none' || p.action === 'kick') {
    const reach = 8;
    p.target.x = p.pos.x + dir.x * reach;
    p.target.y = p.pos.y + dir.y * reach;
  } else {
    p.target.x = p.pos.x;
    p.target.y = p.pos.y;
  }

  if (hasBall) {
    if (pad.shoot) {
      p.charging = true;
      p.charge = Math.min(PHYS.maxCharge, p.charge + dt);
    } else if (p.charging) {
      const c = clamp(p.charge / PHYS.maxCharge, 0, 1);
      p.charging = false;
      p.charge = 0;
      // Visée : la direction verticale du stick choisit le côté du but.
      const aim = mag > 0.2 ? clamp(pad.my * 1.2, -1, 1) : 0;
      shoot(s, p, aim, Math.max(0.25, c));
      return false;
    }
    if (pad.pass && !prev.pass && !p.charging) {
      const t = choosePassTarget(s, p, mag > 0.2 ? dir : { x: Math.cos(p.facing), y: Math.sin(p.facing) }, false) ?? choosePassTarget(s, p, null, false);
      if (t) passTo(s, p, t, false);
      return false;
    }
    if (pad.lob && !prev.lob && !p.charging) {
      const t = choosePassTarget(s, p, mag > 0.2 ? dir : null, true) ?? choosePassTarget(s, p, null, true);
      if (t) passTo(s, p, t, true);
      return false;
    }
  } else {
    p.charging = false;
    p.charge = 0;
    if (pad.shoot && !prev.shoot) {
      startTackle(p, mag > 0.2 ? dir : { x: s.ball.pos.x - p.pos.x, y: s.ball.pos.y - p.pos.y });
    }
  }
  return pad.sprint && mag > 0.15;
}
