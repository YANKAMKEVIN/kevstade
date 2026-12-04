// Identité « album de vignettes » : structure des vignettes et des pages, vocabulaire, tailles de
// cibles, mouvement au repos, polices embarquées, et absence des composants de l'ancienne interface.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MAX_SQUAD } from '../src/career/market';
import { createCareer, myClub } from '../src/career/world';
import type { App } from '../src/game/app';
import { chapitre, enTete, photoStyle } from '../src/ui/album/page';
import { portraitSvg, tenueDe } from '../src/ui/album/portrait';
import { caseVide, numeroCase, vignetteJoueur } from '../src/ui/album/vignette';
import { rarete } from '../src/ui/fmt';
import { achLine, honoursTab } from '../src/ui/screens/honours';
import { TABS, hubFrame, homeTab } from '../src/ui/screens/hub';
import { marketTab } from '../src/ui/screens/market';
import { playerCard, squadTab, tacticsTab } from '../src/ui/screens/squad';
import { ALBUM_CSS, ALL_CSS, rule } from './support/css';

const career = createCareer({ seed: 7, managerName: 'Test', clubId: 'fc-quartier-nord' });
const app = { career, ui: {}, tab: 'effectif' } as unknown as App;
const me = myClub(career);
const src = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
const screens = readdirSync(new URL('../src/ui/screens/', import.meta.url)).map((f) => src(`ui/screens/${f}`)).join('\n') + src('game/matchRunner.ts') + src('input/touch.ts');
const px = (r: string, prop: string): number => Number(new RegExp(`(?:^|[;\\s])${prop}: (\\d+)px`).exec(r)?.[1] ?? NaN);

describe('album : vignettes de joueurs', () => {
  const p = career.players[me.squad[0]!]!;
  it('une vignette porte numéro de case, poste, note, nom et buste aux couleurs du club', () => {
    const html = vignetteJoueur(p, { tenue: tenueDe(me, p), n: 7, attrs: 'data-act="sel-player"' });
    expect(html).toMatch(/^<button class="vignette"/);
    expect(html).toContain('N° 07');
    expect(html).toContain(`class="pos ${p.pos}"`);
    expect(html).toMatch(/class="ovr o[1-5]"/);
    expect(html).toContain(`<span class="vignette__nom">${p.last}</span>`);
    expect(html).toContain(tenueDe(me, p).primary);
    expect(html).toContain('aria-label="');
  });
  it('sans action, la vignette n’est pas un bouton ; une star est brillante et garde son portrait peint', () => {
    expect(vignetteJoueur(p, { tenue: tenueDe(me, p), n: 1 })).toMatch(/^<div class="vignette"/);
    const star = vignetteJoueur({ ...p, star: 3 }, { tenue: tenueDe(me, p), n: 1 });
    expect(star).toContain('vignette--brillante');
    expect(star).toContain('vignette__img--peint');
  });
  it('gardien : tenue du gardien ; étiquettes échappées', () => {
    const gk = Object.values(career.players).find((x) => x.clubId === me.id && x.pos === 'GK')!;
    expect(tenueDe(me, gk).primary).toBe(me.keeperKit);
    expect(vignetteJoueur(p, { tenue: tenueDe(me, p), n: 1, etiquettes: [{ texte: '<b>', ton: 'rouge' }] })).toContain('vignette__etiq--rouge">&lt;b&gt;');
  });
  it('buste : toutes les combinaisons de peau, cheveux et coupe se dessinent', () => {
    for (let i = 0; i < 12; i++) {
      const svg = portraitSvg({ skin: i, hair: i, hairStyle: i }, { primary: '#111111', secondary: '#eeeeee' }, i);
      expect(svg).toContain('<svg class="portrait"');
      expect(svg).not.toContain('undefined');
    }
  });
  it('rareté croissante avec la note ; numéros sur deux chiffres', () => {
    expect([40, 55, 65, 75, 90].map(rarete)).toEqual(['o1', 'o2', 'o3', 'o4', 'o5']);
    expect(numeroCase(3)).toBe('N° 03');
    expect(numeroCase(14)).toBe('N° 14');
  });
  it('case vide : numéro en filigrane, bouton seulement si elle mène quelque part', () => {
    expect(caseVide(9, 'À coller')).toMatch(/^<div class="case" ><span class="case__num" aria-hidden="true">09<\/span>/);
    expect(caseVide(9, 'À coller', 'data-act="tab"')).toMatch(/^<button class="case" data-act="tab">/);
  });
});

describe('album : pages de carrière', () => {
  it('effectif : une vignette par joueur, puis des cases vides jusqu’à l’effectif maximal', () => {
    const html = squadTab(app);
    expect(html).toContain('data-testid="squad"');
    expect(html.match(/data-act="sel-player"/g)).toHaveLength(me.squad.length);
    expect(html.match(/class="case"/g)).toHaveLength(MAX_SQUAD - me.squad.length);
    for (const id of me.squad) expect(html).toContain(`data-testid="player-${id}"`);
    expect(html).not.toContain('<table');
  });
  it('fiche du joueur : sa vignette, puis PROLONGER, échange et DÉCOLLER', () => {
    const html = playerCard(app, career.players[me.squad[0]!]!);
    expect(html).toContain('data-testid="player-card"');
    expect(html).toContain('class="vignette"');
    for (const act of ['renew', 'toggle-list', 'release']) expect(html).toContain(`data-act="${act}"`);
    expect(html).toContain('DÉCOLLER');
  });
  it('classeur : neuf intercalaires, en-tête de chapitre numéroté sur chaque page sauf l’accueil', () => {
    expect(TABS).toHaveLength(9);
    const page = hubFrame(app, '');
    expect(page.match(/class="tab /g)).toHaveLength(9);
    expect(page).toContain('class="col-12 photo chapitre"');
    expect(page).toContain('PAGE 2');
    expect(hubFrame({ ...app, tab: 'accueil' } as unknown as App, '')).not.toContain('chapitre');
  });
  it('les autres pages gardent leurs repères de test', () => {
    expect(homeTab(app)).toContain('data-testid="play-match"');
    expect(tacticsTab(app)).toContain('data-testid="lineup"');
    expect(marketTab(app)).toContain('data-testid="market"');
    expect(honoursTab(app)).toContain('class="case"');
  });
  it('succès : étoile une fois gagné, numéro de case tant qu’il est verrouillé', () => {
    expect(achLine('Nom', 'Desc', 4, true)).toContain('>★<');
    const locked = achLine('Nom', 'Desc', 4, false);
    expect(locked).toContain('ach locked');
    expect(locked).toContain('>04<');
  });
  it('photos et en-têtes : illustration peinte, repli tramé, bouton de retour', () => {
    expect(photoStyle('titre')).toContain('url(');
    expect(photoStyle('inexistante')).toContain('radial-gradient');
    const h = enTete({ art: 'vestiaire', titre: 'A & B', retour: 'data-act="title"' });
    expect(h).toContain('<button class="btn btn--blanc btn--small" data-act="title">');
    expect(h).toContain('A &amp; B');
    expect(chapitre('bureau', 'CLUB', 7)).toContain('PAGE 7');
  });
});

describe('album : vocabulaire', () => {
  it('« Coup d’envoi » remplace « Jouer » comme action principale', () => {
    const title = src('ui/screens/title.ts');
    expect(title).toMatch(/data-testid="play">COUP D\\'ENVOI</);
    expect(src('ui/screens/friendly.ts')).toMatch(/data-testid="friendly-go">COUP D\\'ENVOI</);
    expect(src('ui/screens/matchday.ts')).toMatch(/data-testid="kickoff">COUP D'ENVOI</);
    // Plus aucun bouton « JOUER » (seul reste le titre de l'aide « COMMENT JOUER »).
    expect(screens.replace(/COMMENT JOUER/g, '')).not.toMatch(/>(RE)?JOUER\b/);
  });
  it('on colle, on décolle, on échange, on tourne la page', () => {
    const market = src('ui/screens/market.ts');
    expect(market.match(/>COLLER</g)).toHaveLength(2);
    expect(market).not.toMatch(/ACHETER|RECRUTER/);
    expect(src('ui/screens/squad.ts')).toContain('>DÉCOLLER<');
    expect(src('ui/screens/squad.ts')).toContain("METTRE À L\\'ÉCHANGE");
    expect(src('ui/screens/matchday.ts')).toContain('>TOURNER LA PAGE<');
  });
});

describe('album : matière, formes et mouvement', () => {
  it('polices embarquées : Bangers pour les titres, Rubik pour le texte, sous-ensemble latin seulement', () => {
    const index = src('ui/album/index.ts');
    const fonts = [...index.matchAll(/'@fontsource\/([^']+)'/g)].map((m) => m[1]);
    expect(fonts).toEqual(['bangers/latin-400.css', 'rubik/latin-400.css', 'rubik/latin-500.css', 'rubik/latin-700.css']);
    expect(ALBUM_CSS['jetons.css']).toMatch(/--titre: 'Bangers'/);
    expect(ALBUM_CSS['jetons.css']).toMatch(/--texte: 'Rubik'/);
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { dependencies: Record<string, string> };
    expect(Object.keys(pkg.dependencies).filter((d) => d.startsWith('@fontsource'))).toEqual(['@fontsource/bangers', '@fontsource/rubik']);
    expect(src('main.ts') + src('scenes.ts') + src('render/stadium.ts') + src('render/sprites.ts')).not.toMatch(/Bebas|Barlow/);
  });
  it('cibles tactiles : boutons, intercalaires, sélecteurs et commandes de match de 48 px au moins', () => {
    for (const sel of ['.btn, .hud__pause', '.tab', '.seg button', 'button.chip', '.field', '.card--ligne']) expect(px(rule(sel), 'min-height'), sel).toBeGreaterThanOrEqual(48);
    for (const sel of ['.tb--tir', '.tb--passe', '.tb--lob', '.tb--sprint', '.hud__pause']) {
      expect(px(rule(sel), 'width'), sel).toBeGreaterThanOrEqual(48);
      expect(px(rule(sel), 'height'), sel).toBeGreaterThanOrEqual(48);
    }
    expect(px(rule('.btn--big'), 'min-height')).toBeGreaterThanOrEqual(60);
  });
  it('bouton : vignette à coin décollé ; action principale : pochette à bords crantés', () => {
    expect(rule('.btn, .hud__pause')).toMatch(/clip-path: polygon\(0 0, calc\(100% - 13px\) 0, 100% 13px/);
    expect(rule('.btn, .hud__pause')).toMatch(/box-shadow: inset 0 0 0 4px var\(--blanc\)/);
    expect((rule('.btn--big').match(/%/g) ?? []).length).toBeGreaterThan(40);
    expect(rule('.btn--big::after')).toMatch(/dashed/);
  });
  it('mouvement au repos : le reflet n’anime que transform, et s’efface en mouvement réduit', () => {
    const frames = /@keyframes reflet \{(.*)\}\n/.exec(ALL_CSS)![1]!;
    expect(frames).toContain('translateX');
    expect(frames.replace(/transform: [^;]+;/g, '')).not.toMatch(/[a-z-]+: /);
    expect(ALL_CSS).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.btn--big::before[^}]*animation: none; display: none;/);
    for (const k of ALL_CSS.matchAll(/@keyframes [a-z-]+ \{((?:[^{}]*\{[^{}]*\})+)\s*\}/g)) expect(k[1]!.replace(/transform: [^;]+;|opacity: [^;]+;/g, ''), k[0].slice(0, 30)).not.toMatch(/(width|height|top|left|right|bottom|margin|padding|filter|box-shadow): /);
  });
  it('perf mobile : aucun flou d’arrière-plan, aucune transition qui recalcule la mise en page', () => {
    expect(ALL_CSS).not.toMatch(/backdrop-filter/);
    for (const t of ALL_CSS.matchAll(/transition: ([^;]+);/g)) expect(t[1]!, t[0]).not.toMatch(/\b(all|width|height|top|left|margin|padding)\b/);
    expect(src('game/matchRunner.ts')).toContain('style.transform = `scaleX(');
  });
  it('zones sûres et mouvement réduit respectés', () => {
    expect(ALL_CSS).toMatch(/env\(safe-area-inset-top/);
    expect(ALL_CSS).toMatch(/env\(safe-area-inset-bottom/);
    expect((ALL_CSS.match(/prefers-reduced-motion: reduce/g) ?? []).length).toBeGreaterThanOrEqual(4);
  });
  it('plus aucun composant de l’ancienne interface', () => {
    for (const vieux of ['btn--ghost', 'btn--corail', 'btn--turq', 'panel--accent', 'chip--turq', 'chip--corail', 'kit-dots', 'artBg(']) expect(screens + ALL_CSS, vieux).not.toContain(vieux);
    // Les couleurs passent par les feuilles de style : pas de jeton de couleur en style inline.
    expect(screens).not.toMatch(/style="[^"]*var\(--(jaune|rouge|nuit)/);
  });
});
