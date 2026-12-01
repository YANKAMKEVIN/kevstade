import type { MatchState, Side } from '../match/types';

/**
 * Fin de match (module pur, testé sous Node) : un titre qui varie d'une victoire à l'autre, une phrase
 * qui nomme la performance (ou, après une défaite, dit pourquoi, en une ligne), puis ce qui attend
 * le joueur ensuite. Le score reste celui du moteur : rien ici ne touche aux règles.
 */
export interface MatchReport {
  /** Buts marqués et encaissés, de notre point de vue. */
  gf: number;
  ga: number;
  /** Tirs au but (nous, eux), s'il y en a eu. */
  pens: [number, number] | null;
  /** Nos buts et les leurs, dans l'ordre du match. */
  goals: { mine: boolean; scorer: string; eclair: boolean }[];
  /** Statistiques du match joué en direct (absentes pour un match simulé). */
  stats: { onTarget: [number, number]; shots: [number, number]; possession: number } | null;
  opponent: string;
}

export type Verdict = 'victoire' | 'nul' | 'defaite';

/** Titres de victoire : ils changent d'un match à l'autre. */
export const WIN_TITLES = [
  'VICTOIRE !',
  'COUP DE TONNERRE',
  'LE STADE CHAVIRE',
  'MAÎTRES DU TERRAIN',
  'LA FOUDRE A FRAPPÉ',
  'SOIRÉE DE GALA',
  'IMPLACABLES',
  'FRAPPE GAGNANTE',
] as const;
export const DRAW_TITLE = 'MATCH NUL';
export const LOSS_TITLE = 'DÉFAITE';

export function verdictOf(r: MatchReport): Verdict {
  if (r.gf !== r.ga) return r.gf > r.ga ? 'victoire' : 'defaite';
  if (r.pens) return r.pens[0] > r.pens[1] ? 'victoire' : 'defaite';
  return 'nul';
}

/** Titre de l'écran de fin : varié pour une victoire, sobre pour un nul ou une défaite. */
export function verdictTitle(seed: number, r: MatchReport): string {
  const v = verdictOf(r);
  if (v === 'nul') return DRAW_TITLE;
  if (v === 'defaite') return LOSS_TITLE;
  return WIN_TITLES[Math.abs(Math.trunc(seed) + r.gf * 7 + r.ga * 3) % WIN_TITLES.length]!;
}

const pl = (n: number, one: string, many: string): string => `${n} ${n > 1 ? many : one}`;

/** Plus gros retard au score pendant le match (0 si jamais mené). */
function worstDeficit(r: MatchReport): [number, number] | null {
  let us = 0;
  let them = 0;
  let worst: [number, number] | null = null;
  for (const g of r.goals) {
    if (g.mine) us++;
    else them++;
    if (them > us && (!worst || them - us > worst[1] - worst[0])) worst = [us, them];
  }
  return worst;
}

/** Meilleur buteur de notre camp et son total. */
function topScorer(r: MatchReport): [string, number] | null {
  const n = new Map<string, number>();
  for (const g of r.goals) if (g.mine && g.scorer) n.set(g.scorer, (n.get(g.scorer) ?? 0) + 1);
  let best: [string, number] | null = null;
  for (const [k, v] of n) if (!best || v > best[1]) best = [k, v];
  return best;
}

/** Une phrase qui nomme ce que le joueur a fait, ou, après une défaite, pourquoi elle est arrivée. */
export function performanceLine(r: MatchReport): string {
  const v = verdictOf(r);
  const st = r.stats;
  if (v === 'victoire') {
    if (r.pens && r.gf === r.ga) return `Vainqueur aux tirs au but (${r.pens[0]} à ${r.pens[1]}) : tes nerfs ont tenu.`;
    const deficit = worstDeficit(r);
    if (deficit && (deficit[1] - deficit[0] >= 2 || r.gf - r.ga <= 1)) return `Mené ${deficit[0]}-${deficit[1]}, tu as renversé le match.`;
    const top = topScorer(r);
    if (top && top[1] >= 3) return `${top[1] === 3 ? 'Triplé' : top[1] === 4 ? 'Quadruplé' : `${top[1]} buts`} de ${top[0]} : la défense adverse n'a rien pu faire.`;
    if (r.ga === 0) return `${pl(r.gf, 'but marqué', 'buts marqués')} sans en encaisser un seul.`;
    const eclairs = r.goals.filter((g) => g.mine && g.eclair).length;
    if (eclairs) return `${pl(eclairs, 'but Éclair', 'buts Éclair')} : ta jauge a fait la différence.`;
    if (st) return `${pl(st.onTarget[0], 'tir cadré', 'tirs cadrés')} contre ${st.onTarget[1]} : tu as été le plus dangereux.`;
    return `Victoire de ${pl(r.gf - r.ga, 'but', 'buts')} d'écart face à ${r.opponent}.`;
  }
  if (v === 'nul') {
    if (st) return `${r.gf}-${r.ga} : ${pl(st.onTarget[0], 'tir cadré', 'tirs cadrés')} pour toi, ${st.onTarget[1]} pour ${r.opponent}.`;
    return `Points partagés face à ${r.opponent}.`;
  }
  if (r.pens && r.gf === r.ga) return `Battu aux tirs au but (${r.pens[0]} à ${r.pens[1]}), après un match à égalité.`;
  if (st && st.onTarget[0] === 0) return 'Aucun tir cadré : approche-toi du but avant de frapper.';
  if (st && st.possession < 40) return `${r.opponent} a eu le ballon ${100 - st.possession} % du temps : enchaîne les passes pour le garder.`;
  if (st && st.onTarget[1] > st.onTarget[0]) return `${r.opponent} a cadré ${st.onTarget[1]} tirs, toi ${st.onTarget[0]} : il a été plus précis.`;
  return `${pl(r.ga, 'but encaissé', 'buts encaissés')} pour ${r.gf} marqué${r.gf > 1 ? 's' : ''} : ta défense a craqué.`;
}

/** Ce qui attend le joueur après un match rapide : affiché en dernier. */
export function friendlyNext(hasCareer: boolean, v: Verdict): string {
  if (!hasCareer) return "À suivre : ta carrière t'attend en Division 4, avec un club de quartier.";
  return v === 'defaite' ? 'À suivre : la revanche est à un toucher.' : "À suivre : ta carrière reprend là où tu l'as laissée.";
}

/** Ce qui attend le joueur après un match de carrière : le prochain rendez-vous, ou le bilan. */
export function careerNext(nextLabel: string | null): string {
  return nextLabel ? `Prochain rendez-vous : ${nextLabel}.` : "Saison terminée : le bilan du président t'attend.";
}

/** Rapport tiré de l'état final du moteur (le camp `side` est le nôtre). */
export function reportFromMatch(s: MatchState, side: Side, opponent: string): MatchReport {
  const o = (1 - side) as Side;
  const pt = s.stats[0].possessionTime + s.stats[1].possessionTime;
  return {
    gf: s.score[side],
    ga: s.score[o],
    pens: s.shootout ? [s.shootout[side], s.shootout[o]] : null,
    goals: s.goals.map((g) => ({ mine: g.side === side, scorer: g.scorerName, eclair: g.eclair })),
    stats: {
      onTarget: [s.stats[side].onTarget, s.stats[o].onTarget],
      shots: [s.stats[side].shots, s.stats[o].shots],
      possession: pt > 0 ? Math.round((s.stats[side].possessionTime / pt) * 100) : 50,
    },
    opponent,
  };
}
