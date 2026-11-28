import { beforeAll, describe, expect, it } from 'vitest';
import { InputHub, readGamepadInto } from '../src/input/input';
import type { PadInput } from '../src/match/types';

type Handler = (e: { code: string; repeat: boolean; preventDefault: () => void }) => void;

/** Cible d'événements minimale (le jeu n'a besoin que de keydown / keyup / blur). */
function fakeWindow(): { win: Window; key: (type: 'keydown' | 'keyup', code: string) => { prevented: boolean }; blur: () => void } {
  const handlers = new Map<string, Handler[]>();
  const win = {
    addEventListener: (type: string, fn: Handler) => handlers.set(type, [...(handlers.get(type) ?? []), fn]),
  } as unknown as Window;
  return {
    win,
    key: (type, code) => {
      const r = { prevented: false };
      for (const h of handlers.get(type) ?? []) h({ code, repeat: false, preventDefault: () => (r.prevented = true) });
      return r;
    },
    blur: () => {
      for (const h of handlers.get('blur') ?? []) h({ code: '', repeat: false, preventDefault: () => {} });
    },
  };
}

function fakePad(axes: number[], pressed: number[]): Gamepad {
  return { axes, buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i), value: 0, touched: false })) } as unknown as Gamepad;
}

beforeAll(() => {
  (globalThis as unknown as { document: unknown }).document = { body: { dataset: { screen: 'match' } } };
});

describe('entrées : clavier, manette et tactile fusionnés sans allocation par image', () => {
  it('read() réutilise le même objet et reflète les touches tenues', () => {
    const { win, key } = fakeWindow();
    const hub = new InputHub(win);
    const a = hub.read();
    expect(a).toEqual({ mx: 0, my: 0, shoot: false, pass: false, lob: false, sprint: false });
    key('keydown', 'KeyD');
    key('keydown', 'KeyK');
    const b = hub.read();
    expect(b).toBe(a);
    expect(b.mx).toBe(1);
    expect(b.shoot).toBe(true);
    key('keyup', 'KeyK');
    expect(hub.read().shoot).toBe(false);
  });

  it('ZQSD, WASD et flèches ; diagonale normalisée', () => {
    const { win, key } = fakeWindow();
    const hub = new InputHub(win);
    key('keydown', 'KeyQ');
    expect(hub.read().mx).toBe(-1);
    key('keyup', 'KeyQ');
    key('keydown', 'ArrowUp');
    key('keydown', 'KeyD');
    const r = hub.read();
    expect(Math.hypot(r.mx, r.my)).toBeCloseTo(1, 10);
    expect(r.mx).toBeGreaterThan(0);
    expect(r.my).toBeLessThan(0);
  });

  it('les flèches et Espace ne font pas défiler la page pendant un match', () => {
    const { win, key } = fakeWindow();
    new InputHub(win);
    expect(key('keydown', 'Space').prevented).toBe(true);
    expect(key('keydown', 'KeyJ').prevented).toBe(false);
  });

  it('perte de focus : plus aucune touche tenue', () => {
    const { win, key, blur } = fakeWindow();
    const hub = new InputHub(win);
    key('keydown', 'ShiftLeft');
    expect(hub.read().sprint).toBe(true);
    blur();
    expect(hub.read().sprint).toBe(false);
  });

  it('appuis ponctuels : vidés à la lecture, tableau vide partagé sinon', () => {
    const { win, key } = fakeWindow();
    const hub = new InputHub(win);
    const empty = hub.consumePressed();
    expect(empty).toHaveLength(0);
    expect(hub.consumePressed()).toBe(empty);
    key('keydown', 'Escape');
    expect([...hub.consumePressed()]).toEqual(['Escape']);
    expect(hub.consumePressed()).toHaveLength(0);
  });

  it('manette : zone morte, croix directionnelle, boutons ; le stick le plus franc l’emporte', () => {
    const { win, key } = fakeWindow();
    const hub = new InputHub(win);
    let pads: (Gamepad | null)[] = [null, fakePad([0.1, -0.1], [])];
    hub.getPads = () => pads;
    expect(hub.read().mx).toBe(0); // zone morte
    expect(hub.lastDevice).toBe('clavier');
    pads = [fakePad([0.9, 0], [0, 7])];
    const r = hub.read();
    expect(r.mx).toBeCloseTo(0.9);
    expect(r.pass).toBe(true);
    expect(r.sprint).toBe(true);
    expect(hub.lastDevice).toBe('manette');
    key('keydown', 'KeyA'); // clavier plus franc (1 > 0.9)
    expect(hub.read().mx).toBe(-1);
    pads = [fakePad([0, 0], [14, 2])];
    key('keyup', 'KeyA');
    const d = hub.read();
    expect(d.mx).toBe(-1);
    expect(d.shoot).toBe(true);
  });

  it('readGamepadInto écrit dans l’objet fourni et renvoie null sans manette', () => {
    const out: PadInput = { mx: 0, my: 0, shoot: false, pass: false, lob: false, sprint: false };
    expect(readGamepadInto(out, [])).toBeNull();
    expect(readGamepadInto(out, [fakePad([0, 0.5], [3])])).toBe(out);
    expect(out.my).toBe(0.5);
    expect(out.lob).toBe(true);
  });

  it('tactile : fusionné, puis remis à zéro en place (les commandes gardent leur référence)', () => {
    const { win } = fakeWindow();
    const hub = new InputHub(win);
    const touch = hub.touch;
    touch.mx = 0.5;
    touch.shoot = true;
    const r = hub.read();
    expect(r.mx).toBe(0.5);
    expect(r.shoot).toBe(true);
    expect(hub.lastDevice).toBe('tactile');
    hub.reset();
    expect(hub.touch).toBe(touch);
    expect(hub.read()).toEqual({ mx: 0, my: 0, shoot: false, pass: false, lob: false, sprint: false });
  });
});
