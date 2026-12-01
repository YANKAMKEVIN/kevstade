import type { MatchState, PadInput } from '../match/types';

/**
 * Premier geste guidé (module pur, testé sous Node) : au tout premier match joué au doigt, une main
 * fantôme désigne le stick pour courir vers le ballon, ou le bouton PASSE quand le joueur contrôlé
 * l'a déjà dans les pieds. Le guidage s'efface au premier geste et ne revient plus.
 */
export type GuideTarget = 'stick' | 'passe';

/** Consigne affichée à côté de la main, selon la cible. */
export const GUIDE_TEXT: Readonly<Record<GuideTarget, string>> = {
  stick: 'Glisse le pouce ici pour courir',
  passe: 'Touche PASSE pour donner le ballon',
};

export interface GuideContext {
  /** Le premier geste a déjà été fait sur cet appareil. */
  done: boolean;
  /** Commandes tactiles à l'écran (la main ne montre que des boutons qu'on peut toucher). */
  touch: boolean;
  /** L'IA joue à la place de l'humain (bot de test, fin de match simulée). */
  auto: boolean;
}

/**
 * Ce que la main désigne à cette image, ou null. Ne renvoie que des constantes : appelé à chaque
 * image, il n'alloue rien.
 */
export function guideStep(s: MatchState, ctx: GuideContext): GuideTarget | null {
  if (ctx.done || !ctx.touch || ctx.auto || s.config.humanSide === null) return null;
  if (s.phase !== 'kickoff' && s.phase !== 'play') return null;
  return s.ball.ownerId === s.controlled ? 'passe' : 'stick';
}

/** Le joueur a fait un vrai geste de jeu : stick poussé franchement ou bouton d'action. */
export function isGesture(i: PadInput): boolean {
  return Math.hypot(i.mx, i.my) >= 0.3 || i.pass || i.shoot || i.lob;
}

/** Main fantôme (index pointé vers le haut), dessinée dans une boîte de 64 × 64. */
export const HAND_PATH =
  'M24 30V12a5 5 0 0110 0v14l12.6 3.2A6 6 0 0151 35.6L49 50a8 8 0 01-8 7H30.5a8 8 0 01-6.4-3.2L13.6 39.7a4.4 4.4 0 016.8-5.5L24 38z';
