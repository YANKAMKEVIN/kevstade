// Couleurs de l'album : les quatre teintes de la planche, textes lisibles (4,5:1 au moins) et
// couleurs qui portent une règle toujours distinctes pour un joueur daltonien (ΔE ≥ 10), en plus
// des symboles qui les doublent.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALBUM_CSS, ALL_CSS, rule } from './support/css';
import { type Deficiency, type Rgb, contrast, deltaE, hex, simulate } from './support/vision';

const jetons = ALBUM_CSS['jetons.css']!;
const token = (name: string): Rgb => {
  const m = jetons.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`jeton introuvable : ${name}`);
  return hex(m[1]!);
};
/** Couleur déclarée (fond ou texte) pour un sélecteur : valeur hexadécimale ou jeton. */
const colorOf = (selector: string, prop: 'background-color' | 'color'): Rgb => {
  const m = new RegExp(`(?:^|[;\\s])${prop}: (#[0-9a-fA-F]{6}|var\\(--([a-z-0-9]+)\\))`).exec(rule(selector));
  if (!m) throw new Error(`${prop} introuvable : ${selector}`);
  return m[2] ? token(m[2]) : hex(m[1]!);
};
const bgOf = (selector: string): Rgb => colorOf(selector, 'background-color');
const ALL: Deficiency[] = ['protanopie', 'deutéranopie', 'tritanopie'];

describe('palette : les quatre couleurs de la planche', () => {
  it('jaune, bleu nuit, blanc et rouge sont les jetons de base', () => {
    expect(jetons).toMatch(/--jaune: #f7d417;/i);
    expect(jetons).toMatch(/--nuit: #0f2b5b;/i);
    expect(jetons).toMatch(/--blanc: #ffffff;/i);
    expect(jetons).toMatch(/--rouge: #d7263d;/i);
  });
  it('plus aucune couleur de l’ancienne identité', () => {
    for (const vieux of ['#0b1230', '#ffd400', '#19d3c5', '#ff4b3e', '#f5efe0', 'turquoise', 'corail', 'creme']) expect(ALL_CSS.toLowerCase(), vieux).not.toContain(vieux);
  });
});

describe('palette : lisibilité des textes (4,5:1 au moins)', () => {
  it('sur la couverture bleu nuit : blanc, jaune et bleu ciel', () => {
    for (const bg of ['nuit', 'nuit-2']) for (const fg of ['blanc', 'jaune', 'ciel']) expect(contrast(token(fg), token(bg)), `${fg} sur ${bg}`).toBeGreaterThanOrEqual(4.5);
  });
  it('sur le papier (blanc, papier teinté, surligneur) : bleu nuit, encre atténuée, rouge foncé, vert', () => {
    for (const bg of ['blanc', 'papier-2', 'surligne']) for (const fg of ['nuit', 'encre-2', 'rouge-2', 'vert']) expect(contrast(token(fg), token(bg)), `${fg} sur ${bg}`).toBeGreaterThanOrEqual(4.5);
    // Onglets et étiquettes grisées : texte bleu nuit.
    expect(contrast(token('nuit'), token('papier-3'))).toBeGreaterThanOrEqual(4.5);
  });
  it('texte de chaque vignette pleine : bleu nuit sur jaune et blanc, blanc sur rouge, bleu nuit et vert', () => {
    for (const bg of ['jaune', 'blanc', 'papier-2']) expect(contrast(token('nuit'), token(bg)), `nuit sur ${bg}`).toBeGreaterThanOrEqual(4.5);
    for (const bg of ['rouge', 'nuit', 'vert', 'gris', 'bleu']) expect(contrast(token('blanc'), token(bg)), `blanc sur ${bg}`).toBeGreaterThanOrEqual(4.5);
  });
  it('chaque bouton, étiquette et cartouche déclare un fond et un texte qui tiennent 4,5:1', () => {
    const paires: [string, string][] = [
      ['.btn--rouge', '.btn--rouge'],
      ['.chip--jaune', '.chip--jaune'],
      ['.chip--rouge', '.chip--rouge'],
      ['.chip--nuit', '.chip--nuit'],
      ['.chip--vert', '.chip--vert'],
      ['.tb--tir', '.tb--tir'],
      ['.tb--passe', '.tb--passe'],
      ['.tb--lob', '.tb--lob'],
      ['.tb--sprint', '.tb--sprint'],
      ['.hud__team', '.hud__team'],
      ['.hud__goals', '.hud__goals'],
      ['.hud__clock', '.hud__clock'],
      ['.guide__bulle', '.guide__bulle'],
      ['.verdict__next', '.verdict__next'],
      ['.vignette__nom', '.vignette__nom'],
      ['.ovr.o4', '.ovr.o4'],
      ['.pos.GK', '.pos.GK'],
    ];
    for (const [sel] of paires) expect(contrast(colorOf(sel, 'color'), bgOf(sel)), sel).toBeGreaterThanOrEqual(4.5);
    // Le bouton de base : bleu nuit sur jaune ; le bouton secondaire : bleu nuit sur papier.
    expect(contrast(token('nuit'), bgOf('.btn, .hud__pause'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('nuit'), bgOf('.btn--blanc'))).toBeGreaterThanOrEqual(4.5);
  });
  it('cartouches à texte blanc : forme, note, poste', () => {
    for (const sel of ['.form .V', '.form .N', '.form .D', '.ovr.o1', '.ovr.o2', '.ovr.o3', '.pos.DEF', '.pos.MID', '.pos.ATT'])
      expect(contrast(token('blanc'), bgOf(sel)), sel).toBeGreaterThanOrEqual(4.5);
  });
  it('verrouillé ou désactivé : case en pointillés, texte toujours lisible (pas d’opacité)', () => {
    for (const sel of ['.btn[disabled]', '.ach.locked', '.ach.locked .medal', '.seg button']) {
      const r = rule(sel);
      expect(r, sel).toMatch(/dashed/);
      expect(r, sel).not.toMatch(/opacity/);
    }
    expect(rule('.case, .card.case')).toMatch(/border: 2px dashed/);
    expect(contrast(colorOf('.btn[disabled]', 'color'), bgOf('.btn[disabled]'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(colorOf('.ach.locked', 'color'), token('blanc'))).toBeGreaterThanOrEqual(4.5);
  });
});

describe('palette : daltonisme (ΔE ≥ 10 dans chaque simulation)', () => {
  const pairs: [string, Rgb, Rgb][] = [
    ['montée / descente, bonne / mauvaise nouvelle', token('vert'), token('rouge')],
    ['nos statistiques / les leurs', bgOf('.stat-bars .nous'), bgOf('.stat-bars .eux')],
    ['forme : victoire / défaite', bgOf('.form .V'), bgOf('.form .D')],
    ['forme : victoire / nul', bgOf('.form .V'), bgOf('.form .N')],
    ['forme : nul / défaite', bgOf('.form .N'), bgOf('.form .D')],
    ['boutons TIR / PASSE', bgOf('.tb--tir'), bgOf('.tb--passe')],
    ['boutons PASSE / LOB', bgOf('.tb--passe'), bgOf('.tb--lob')],
    ['boutons TIR / LOB', bgOf('.tb--tir'), bgOf('.tb--lob')],
    ['boutons SPRINT / PASSE', bgOf('.tb--sprint'), bgOf('.tb--passe')],
    ['postes : défenseur / milieu', bgOf('.pos.DEF'), bgOf('.pos.MID')],
    ['postes : milieu / attaquant', bgOf('.pos.MID'), bgOf('.pos.ATT')],
    ['postes : défenseur / attaquant', bgOf('.pos.DEF'), bgOf('.pos.ATT')],
    ['postes : gardien / milieu', bgOf('.pos.GK'), bgOf('.pos.MID')],
  ];
  for (const [label, a, b] of pairs)
    it(label, () => {
      for (const d of ALL) expect(deltaE(simulate(a, d), simulate(b, d)), `${label} en ${d}`).toBeGreaterThanOrEqual(10);
    });
  it('la couleur n’est jamais seule : flèches de zone, symboles des messages, lettres de forme, icône du verdict', () => {
    const hub = readFileSync(new URL('../src/ui/screens/hub.ts', import.meta.url), 'utf8');
    expect(hub).toContain('zone--up');
    expect(hub).toContain('zone--down');
    expect(hub).toContain('<i class="${f}">${f}</i>');
    for (const t of ['bonne', 'mauvaise', 'offre', 'info']) expect(ALL_CSS).toMatch(new RegExp(`\\.ic\\.${t}::before \\{ content: '[^']+'; \\}`));
    const verdict = readFileSync(new URL('../src/ui/verdict.ts', import.meta.url), 'utf8');
    expect(verdict).toContain("{ victoire: '★', nul: '=', defaite: '✕' }");
    // Carte choisie : une coche en plus du surligneur.
    expect(rule('.card.sel::after')).toContain("content: '✓'");
  });
});
