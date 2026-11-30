import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { InputHub, isEditable } from '../src/input/input';
import { PadMenu, REPET_DELAI, REPET_PAS } from '../src/input/padMenu';
import { pickInDirection, type Rect } from '../src/ui/nav';

/** Fausse manette : axes et numéros des boutons enfoncés. */
function pad(pressed: number[] = [], axes: number[] = [0, 0, 0, 0]): Gamepad {
  return { axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: 0, touched: false })) } as unknown as Gamepad;
}
const one = (g: Gamepad | null): ArrayLike<Gamepad | null> => [g, null, null, null];

describe('manette dans les menus : fronts montants et répétition', () => {
  it('A, B et Start ne comptent qu’à l’appui, pas tant qu’ils restent enfoncés', () => {
    const m = new PadMenu();
    expect(m.poll(one(pad()), 0)).toEqual([]);
    expect(m.poll(one(pad([0])), 16)).toEqual(['valider']);
    expect(m.poll(one(pad([0])), 32)).toEqual([]);
    expect(m.poll(one(pad([])), 48)).toEqual([]);
    expect(m.poll(one(pad([1, 9])), 64)).toEqual(['retour', 'start']);
  });

  it('un bouton déjà enfoncé au branchement (ou après forget) attend d’être relâché', () => {
    const m = new PadMenu();
    expect(m.poll(one(pad([0])), 0)).toEqual([]);
    expect(m.poll(one(pad([])), 16)).toEqual([]);
    expect(m.poll(one(pad([0])), 32)).toEqual(['valider']);
    m.forget();
    expect(m.poll(one(pad([0])), 48)).toEqual([]);
  });

  it('une direction tenue se répète après un délai, puis à rythme régulier', () => {
    const m = new PadMenu();
    m.poll(one(pad()), 0);
    expect(m.poll(one(pad([13])), 100)).toEqual(['bas']);
    expect(m.poll(one(pad([13])), 100 + REPET_DELAI - 1)).toEqual([]);
    expect(m.poll(one(pad([13])), 100 + REPET_DELAI)).toEqual(['bas']);
    expect(m.poll(one(pad([13])), 100 + REPET_DELAI + REPET_PAS - 1)).toEqual([]);
    expect(m.poll(one(pad([13])), 100 + REPET_DELAI + REPET_PAS)).toEqual(['bas']);
    // Changer de direction compte tout de suite.
    expect(m.poll(one(pad([15])), 100 + REPET_DELAI + REPET_PAS + 1)).toEqual(['droite']);
  });

  it('le stick : zone morte large, axe dominant', () => {
    const m = new PadMenu();
    m.poll(one(pad()), 0);
    expect(m.poll(one(pad([], [0.3, -0.4])), 10)).toEqual([]);
    expect(m.poll(one(pad([], [0.2, -0.9])), 20)).toEqual(['haut']);
    expect(m.poll(one(pad([], [0, 0])), 30)).toEqual([]);
    expect(m.poll(one(pad([], [-0.8, 0.6])), 40)).toEqual(['gauche']);
  });

  it('sans manette, rien ; la première manette branchée est lue, quel que soit son rang', () => {
    const m = new PadMenu();
    expect(m.poll([], 0)).toEqual([]);
    m.poll([null, pad()], 10);
    expect(m.poll([null, pad([0])], 20)).toEqual(['valider']);
  });

  it('le tableau rendu est réutilisé (aucune allocation par image)', () => {
    const m = new PadMenu();
    const a = m.poll(one(pad()), 0);
    expect(m.poll(one(pad([0])), 10)).toBe(a);
  });
});

const R = (left: number, top: number, w = 100, h = 40): Rect => ({ left, top, right: left + w, bottom: top + h });

describe('focus par direction (flèches, croix, stick)', () => {
  // Grille 3 × 2 : deux rangées de trois boutons.
  const grid = [R(0, 0), R(120, 0), R(240, 0), R(0, 60), R(120, 60), R(240, 60)];

  it('reste dans la même colonne ou la même rangée', () => {
    expect(pickInDirection(grid[1]!, grid, 'bas')).toBe(4);
    expect(pickInDirection(grid[4]!, grid, 'haut')).toBe(1);
    expect(pickInDirection(grid[3]!, grid, 'droite')).toBe(4);
    expect(pickInDirection(grid[5]!, grid, 'gauche')).toBe(4);
  });

  it('rien dans la direction : -1 (pas de saut au hasard)', () => {
    expect(pickInDirection(grid[0]!, grid, 'haut')).toBe(-1);
    expect(pickInDirection(grid[2]!, grid, 'droite')).toBe(-1);
  });

  it('deux cartes d’une même rangée, de hauteurs différentes, ne sont pas l’une sous l’autre', () => {
    // Avant : « bas » sur l'emplacement 1 allait sur l'emplacement 2 (plus haut d'un pixel), et retour.
    const cards = [R(0, 100, 280, 140), R(300, 100, 280, 141), R(600, 100, 280, 141)];
    expect(pickInDirection(cards[0]!, cards, 'bas')).toBe(-1);
    expect(pickInDirection(cards[1]!, cards, 'haut')).toBe(-1);
    expect(pickInDirection(cards[0]!, cards, 'droite')).toBe(1);
  });

  it('préfère le bouton aligné au plus proche en diagonale', () => {
    const from = R(0, 0, 100, 40);
    const aligned = R(0, 200, 100, 40);
    const diagonal = R(150, 80, 100, 40);
    expect(pickInDirection(from, [diagonal, aligned], 'bas')).toBe(1);
  });

  it('un grand bouton sous une rangée de petits est atteint depuis chacun d’eux', () => {
    const row = [R(0, 0, 80, 40), R(100, 0, 80, 40), R(200, 0, 80, 40)];
    const big = R(0, 80, 280, 60);
    for (const r of row) expect(pickInDirection(r, [...row, big], 'bas')).toBe(3);
  });
});

type Handler = (e: { code: string; repeat: boolean; target?: unknown; preventDefault: () => void }) => void;
function fakeWindow(): { win: Window; key: (code: string, target?: unknown) => void } {
  const handlers = new Map<string, Handler[]>();
  const win = { addEventListener: (t: string, fn: Handler) => handlers.set(t, [...(handlers.get(t) ?? []), fn]) } as unknown as Window;
  return { win, key: (code, target) => handlers.get('keydown')?.forEach((h) => h({ code, repeat: false, target, preventDefault: () => {} })) };
}
const body = { dataset: { screen: 'title' } };

describe('les appuis des menus ne passent pas au match', () => {
  beforeAll(() => {
    (globalThis as unknown as { document: unknown }).document = { body };
  });
  beforeEach(() => {
    body.dataset.screen = 'title';
  });

  it('Échap ou P appuyés dans les menus ne sont pas gardés pour le match', () => {
    // Avant : ils attendaient dans la file et mettaient le match en pause dès le coup d'envoi.
    const { win, key } = fakeWindow();
    const hub = new InputHub(win);
    key('Escape');
    key('KeyP');
    body.dataset.screen = 'match';
    expect(hub.consumePressed()).toEqual([]);
    key('KeyP');
    expect(hub.consumePressed()).toEqual(['KeyP']);
  });

  it('ce qu’on tape dans un champ n’est ni une touche tenue ni un appui', () => {
    const { win, key } = fakeWindow();
    const hub = new InputHub(win);
    body.dataset.screen = 'match';
    const field = { tagName: 'INPUT', type: 'text', isContentEditable: false };
    key('KeyK', field);
    key('KeyP', field);
    expect(hub.read().shoot).toBe(false);
    expect(hub.consumePressed()).toEqual([]);
  });

  it('reset() vide aussi la file des appuis', () => {
    const { win, key } = fakeWindow();
    const hub = new InputHub(win);
    body.dataset.screen = 'match';
    key('Escape');
    hub.reset();
    expect(hub.consumePressed()).toEqual([]);
  });

  it('après reset(), un bouton de manette encore enfoncé ne compte qu’une fois relâché', () => {
    // Le A qui valide REPRENDRE ne doit pas devenir une passe à la reprise.
    const { win } = fakeWindow();
    const hub = new InputHub(win);
    let g = pad([0], [0.9, 0]);
    hub.getPads = () => one(g);
    expect(hub.read().pass).toBe(true);
    hub.reset();
    const r = hub.read();
    expect(r.pass).toBe(false);
    expect(r.mx).toBeCloseTo(0.9);
    g = pad([]);
    expect(hub.read().pass).toBe(false);
    g = pad([0]);
    expect(hub.read().pass).toBe(true);
  });

  it('isEditable : champs de texte oui, curseurs et boutons non', () => {
    expect(isEditable({ tagName: 'INPUT', type: 'text' } as unknown as EventTarget)).toBe(true);
    expect(isEditable({ tagName: 'TEXTAREA' } as unknown as EventTarget)).toBe(true);
    expect(isEditable({ tagName: 'INPUT', type: 'range' } as unknown as EventTarget)).toBe(false);
    expect(isEditable({ tagName: 'BUTTON' } as unknown as EventTarget)).toBe(false);
    expect(isEditable(null)).toBe(false);
  });
});
