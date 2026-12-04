import type { Club, Player } from '../../career/types';
import { HAIRS, SKINS } from '../../render/sprites';

export interface Tenue {
  /** Couleur principale du maillot. */
  primary: string;
  /** Couleur du col, des manches et du numéro. */
  secondary: string;
}

/** Coupes dessinées par-dessus la tête (0 : ras, 1 : court, 2 : touffe, 3 : long, 4 : crête). */
const COUPES = [
  'M33 30 C33 17 67 17 67 30 C60 24 40 24 33 30 Z',
  'M31 34 C28 14 72 14 69 34 C64 25 58 22 50 22 C42 22 36 25 31 34 Z',
  'M29 34 C22 8 78 8 71 34 C68 24 60 19 50 19 C40 19 32 24 29 34 Z',
  'M30 50 C24 10 76 10 70 50 L66 32 C62 24 56 21 50 21 C44 21 38 24 34 32 Z',
  'M44 26 C44 8 56 8 56 26 C54 22 46 22 44 26 Z',
];

/**
 * Buste dessiné d'un joueur pour sa vignette : peau, coupe et maillot viennent de sa fiche et de
 * la tenue du club (les mêmes couleurs que sur le terrain).
 */
export function portraitSvg(look: { skin: number; hair: number; hairStyle: number }, tenue: Tenue, numero: number): string {
  const skin = SKINS[look.skin % SKINS.length]!;
  const hair = HAIRS[look.hair % HAIRS.length]!;
  const coupe = COUPES[look.hairStyle % COUPES.length]!;
  return `<svg class="portrait" viewBox="0 0 100 100" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <path d="M8 100 C8 74 26 66 40 63 L60 63 C74 66 92 74 92 100 Z" fill="${tenue.primary}" stroke="rgba(10,31,69,.55)" stroke-width="2"/>
    <path d="M40 63 L50 74 L60 63 L56 60 L44 60 Z" fill="${tenue.secondary}"/>
    <rect x="43" y="50" width="14" height="16" rx="4" fill="${skin}"/>
    <ellipse cx="50" cy="37" rx="17" ry="19" fill="${skin}" stroke="rgba(10,31,69,.45)" stroke-width="1.5"/>
    <path d="${coupe}" fill="${hair}"/>
    <text x="50" y="94" text-anchor="middle" font-size="17" fill="${tenue.secondary}" stroke="rgba(10,31,69,.5)" stroke-width=".6" style="font-family:var(--titre)">${numero}</text>
  </svg>`;
}

/** Tenue portée sur la vignette : celle du club, ou celle du gardien. */
export function tenueDe(club: Club, p: Player): Tenue {
  return p.pos === 'GK' ? { primary: club.keeperKit, secondary: '#0f2b5b' } : { primary: club.kit.primary, secondary: club.kit.secondary };
}
