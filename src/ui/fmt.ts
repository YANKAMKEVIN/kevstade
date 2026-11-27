import type { Club, Player } from '../career/types';
import { overall } from '../career/players';
import type { Role } from '../match/types';
import { crestSvg } from './crest';
import { esc } from './dom';

export const POS_LABEL: Record<Role, string> = { GK: 'GB', DEF: 'DÉF', MID: 'MIL', ATT: 'ATT' };
export const ATTR_LABEL: Record<string, string> = { speed: 'Vitesse', shot: 'Tir', pass: 'Passe', tackle: 'Tacle', keeper: 'Gardien', stamina: 'Endurance' };

export function ovrBadge(v: number): string {
  const c = v >= 80 ? 'o5' : v >= 70 ? 'o4' : v >= 60 ? 'o3' : v >= 50 ? 'o2' : 'o1';
  return `<span class="ovr ${c}">${v}</span>`;
}

export function posBadge(r: Role): string {
  return `<span class="pos ${r}">${POS_LABEL[r]}</span>`;
}

export function clubCell(c: Club | undefined, size = 22, short = false): string {
  if (!c) return '—';
  return `<span class="club-cell">${crestSvg(c.crest, size, c.name)}<span>${esc(short ? c.short : c.name)}</span></span>`;
}

export function playerOvr(p: Player): string {
  return ovrBadge(overall(p));
}

/** Étoiles de potentiel (1 à 5). */
export function potentialStars(p: Player): string {
  const n = Math.max(1, Math.min(5, Math.round((p.potential - 40) / 11)));
  return `<span title="Potentiel" style="color:var(--jaune);letter-spacing:1px">${'★'.repeat(n)}<span style="opacity:.25">${'★'.repeat(5 - n)}</span></span>`;
}
