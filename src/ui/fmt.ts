import type { Club, Player } from '../career/types';
import { overall } from '../career/players';
import type { Role } from '../match/types';
import { crestSvg } from './crest';
import { esc } from './dom';

export const POS_LABEL: Record<Role, string> = { GK: 'GB', DEF: 'DÉF', MID: 'MIL', ATT: 'ATT' };
export const ATTR_LABEL: Record<string, string> = { speed: 'Vitesse', shot: 'Tir', pass: 'Passe', tackle: 'Tacle', keeper: 'Gardien', stamina: 'Endurance' };

/** Rareté d'une note : la couleur du cartouche et le brillant de la vignette suivent cette échelle. */
export function rarete(v: number): 'o1' | 'o2' | 'o3' | 'o4' | 'o5' {
  return v >= 80 ? 'o5' : v >= 70 ? 'o4' : v >= 60 ? 'o3' : v >= 50 ? 'o2' : 'o1';
}

export function ovrBadge(v: number): string {
  return `<span class="ovr ${rarete(v)}">${v}</span>`;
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
  return `<span class="potentiel" title="Potentiel" aria-label="Potentiel ${n} sur 5">${'★'.repeat(n)}<span class="potentiel__vide">${'★'.repeat(5 - n)}</span></span>`;
}
