/**
 * Banc d'essai visuel (scenes.html?scene=…) : une scène de match figée, rendue à l'identique
 * à chaque fois (graine fixe, aucune entrée, pas de temps fixe, pas d'effets aléatoires).
 * Sert aux captures de référence Playwright (e2e/specs/visual.spec.ts).
 */
import '@fontsource/bebas-neue/400.css';
import '@fontsource/barlow-condensed/800.css';
import { awayKit, clubTeamSetup, kitClash } from './career/matchSetup';
import { clubsInDivision, createCareer } from './career/world';
import { createMatch, stepMatch } from './match/engine';
import type { MatchState } from './match/types';
import { MatchRenderer } from './render/renderer';
import { themeFor } from './render/theme';

export interface SceneDef {
  division: number;
  stars?: boolean;
  seed: number;
  /** Avance le match jusqu'à la scène voulue. */
  until: (s: MatchState) => boolean;
  /** Joueur mis en évidence (anneau du joueur contrôlé). */
  controlled?: number;
}

export const SCENES: Record<string, SceneDef> = {
  'coup-envoi': { division: 3, seed: 11, until: (s) => s.tick >= 20, controlled: 4 },
  'jeu-d2': { division: 1, seed: 23, until: (s) => s.tick >= 1500, controlled: 3 },
  but: { division: 2, seed: 5, until: (s) => s.phase === 'goal' && s.phaseTime > 0.6 },
  'etoiles-nuit': { division: 0, stars: true, seed: 42, until: (s) => s.tick >= 2400 },
};

declare global {
  interface Window {
    __sceneReady?: boolean;
    __sceneInfo?: unknown;
  }
}

async function main(): Promise<void> {
  const name = new URLSearchParams(location.search).get('scene') ?? 'coup-envoi';
  const def = SCENES[name];
  if (!def) throw new Error(`Scène inconnue : ${name}`);
  // Les polices dessinées dans le canvas doivent être prêtes avant le rendu.
  await Promise.all([document.fonts.load('700 24px "Bebas Neue"'), document.fonts.load('800 24px "Barlow Condensed"')]);

  const career = createCareer({ seed: 2026, managerName: 'Visuel', clubId: 'fc-quartier-nord' });
  const [home, away] = clubsInDivision(career, def.division);
  const s = createMatch(clubTeamSetup(career, home!), awayKit(clubTeamSetup(career, away!), kitClash(home!, away!), home!.kit.primary), {
    halfSeconds: 120,
    seed: def.seed,
    humanSide: null,
    knockout: false,
  });
  let n = 0;
  while (!def.until(s) && n++ < 20000) stepMatch(s, null);

  const canvas = document.getElementById('scene') as HTMLCanvasElement;
  const r = new MatchRenderer(canvas, { maxDpr: 1, showRadar: true });
  r.setup(s, themeFor(def.division, !!def.stars));
  r.resize();
  // La caméra converge vers le ballon : 90 images à pas fixe, état du match figé.
  for (let i = 0; i < 90; i++) r.render(s, 1 / 60, def.controlled ?? null);
  window.__sceneInfo = { scene: name, tick: s.tick, phase: s.phase, score: s.score };
  window.__sceneReady = true;
}

void main();
