import { performanceLine, verdictOf, verdictTitle, type MatchReport } from '../game/praise';
import { esc } from './dom';

/** Symbole du verdict : la couleur n'est jamais seule à dire si l'on a gagné. */
const ICON = { victoire: '★', nul: '=', defaite: '✕' } as const;

/** Élément qui arrive en file : chacun 300 ms après le précédent (aucun délai en mouvement réduit). */
export const inLine = (i: number): string => `class="enfile" style="--i:${i}"`;

/** Titre (varié en cas de victoire) et phrase qui nomme la performance ou la cause de la défaite. */
export function verdictHead(seed: number, r: MatchReport, lineAt = 2): { title: string; line: string } {
  const v = verdictOf(r);
  return {
    title: `<div class="verdict verdict--${v} enfile" style="--i:0" data-testid="verdict" data-verdict="${v}"><span class="verdict__icon" aria-hidden="true">${ICON[v]}</span>${esc(verdictTitle(seed, r))}</div>`,
    line: `<p class="verdict__line enfile" style="--i:${lineAt}" data-testid="performance">${esc(performanceLine(r))}</p>`,
  };
}

/** La suite (prochaine récompense, prochain rendez-vous) : toujours le dernier élément de la file. */
export const nextLine = (i: number, text: string): string =>
  `<p class="verdict__next enfile" style="--i:${i}" data-testid="next-reward"><span aria-hidden="true">➜</span> ${esc(text)}</p>`;
