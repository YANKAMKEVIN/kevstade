// Couleurs de l'interface : textes lisibles (4,5:1 au moins) et couleurs qui portent une règle
// toujours distinctes pour un joueur daltonien (ΔE ≥ 10), en plus des symboles qui les doublent.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type Deficiency, type Rgb, contrast, deltaE, hex, simulate } from './support/vision';

const css = readFileSync(new URL('../src/ui/styles.css', import.meta.url), 'utf8');
const grille = readFileSync(new URL('../src/ui/grille.css', import.meta.url), 'utf8');
const token = (name: string): Rgb => {
  const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`jeton introuvable : ${name}`);
  return hex(m[1]!);
};
/** Couleur de fond déclarée pour un sélecteur (première occurrence exacte). */
const bgOf = (selector: string): Rgb => {
  const i = css.indexOf(`${selector} {`);
  if (i < 0) throw new Error(`sélecteur introuvable : ${selector}`);
  const m = css.slice(i, css.indexOf('}', i)).match(/background: (#[0-9a-fA-F]{6}|var\(--([a-z-0-9]+)\))/);
  if (!m) throw new Error(`fond introuvable : ${selector}`);
  return m[2] ? token(m[2]) : hex(m[1]!);
};
/** Couleur posée sur un fond semi-transparent, lui-même sur la nuit. */
const over = (c: Rgb, a: number, base: Rgb): Rgb => c.map((v, i) => Math.round(v * a + base[i]! * (1 - a))) as Rgb;
const ALL: Deficiency[] = ['protanopie', 'deutéranopie', 'tritanopie'];

describe('palette : lisibilité des textes (4,5:1 au moins)', () => {
  it('crème et gris sur les trois nuits, et sur un panneau translucide', () => {
    for (const bg of ['nuit', 'nuit-2', 'nuit-3'])
      for (const fg of ['creme', 'gris', 'jaune', 'turquoise', 'vert']) expect(contrast(token(fg), token(bg)), `${fg} sur ${bg}`).toBeGreaterThanOrEqual(4.5);
    // Le corail ne sert de texte que sur les nuits les plus sombres (verdict de défaite, flèche de descente).
    for (const bg of ['nuit', 'nuit-2']) expect(contrast(token('corail'), token(bg)), `corail sur ${bg}`).toBeGreaterThanOrEqual(4.5);
    // Bouton discret : crème sur 10 % de crème posé sur la nuit.
    expect(contrast(token('creme'), over(token('creme'), 0.1, token('nuit')))).toBeGreaterThanOrEqual(4.5);
  });
  it('texte nuit sur chaque bouton plein, y compris le TIR corail (autrefois crème, 2,9:1)', () => {
    for (const bg of ['jaune', 'turquoise', 'corail', 'creme']) expect(contrast(token('nuit'), token(bg)), `nuit sur ${bg}`).toBeGreaterThanOrEqual(4.5);
    expect(css).toMatch(/\.tb--tir \{[^}]*color: var\(--nuit\)/);
    expect(css).toMatch(/\.btn--corail \{[^}]*color: var\(--nuit\)/);
    expect(css).toMatch(/\.chip--corail \{[^}]*color: var\(--nuit\)/);
  });
  it('pastilles à texte crème : forme, note, poste et puce verte', () => {
    for (const sel of ['.chip--vert', '.form .V', '.form .N', '.form .D', '.ovr.o1', '.ovr.o2', '.ovr.o3', '.pos.GK', '.pos.DEF', '.pos.MID', '.pos.ATT'])
      expect(contrast(token('creme'), bgOf(sel)), sel).toBeGreaterThanOrEqual(4.5);
  });
});

describe('palette : daltonisme (ΔE ≥ 10 dans chaque simulation)', () => {
  const pairs: [string, Rgb, Rgb][] = [
    ['montée / descente, bonne / mauvaise nouvelle', token('vert'), token('corail')],
    ['nos statistiques / les leurs', token('jaune'), token('turquoise')],
    ['forme : victoire / défaite', bgOf('.form .V'), bgOf('.form .D')],
    ['forme : victoire / nul', bgOf('.form .V'), bgOf('.form .N')],
    ['forme : nul / défaite', bgOf('.form .N'), bgOf('.form .D')],
    ['boutons TIR / PASSE', token('corail'), token('jaune')],
    ['boutons PASSE / LOB', token('jaune'), token('turquoise')],
    ['boutons TIR / LOB', token('corail'), token('turquoise')],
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
    for (const t of ['bonne', 'mauvaise', 'offre', 'info']) expect(grille).toMatch(new RegExp(`\\.ic\\.${t}::before \\{ content: '[^']+'; \\}`));
    const verdict = readFileSync(new URL('../src/ui/verdict.ts', import.meta.url), 'utf8');
    expect(verdict).toContain("{ victoire: '★', nul: '=', defaite: '✕' }");
  });
});
