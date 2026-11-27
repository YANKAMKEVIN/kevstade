import type { PadInput } from '../match/types';

/** Fusionne clavier, manette et commandes tactiles en une seule entrée de match. */
export class InputHub {
  private keys = new Set<string>();
  touch: PadInput = { mx: 0, my: 0, shoot: false, pass: false, lob: false, sprint: false };
  /** Appuis ponctuels (menus, pause) consommés par l'interface. */
  private pressed: string[] = [];
  lastDevice: 'clavier' | 'manette' | 'tactile' = 'clavier';

  constructor(target: Window = window) {
    target.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      this.pressed.push(e.code);
      this.lastDevice = 'clavier';
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && document.body.dataset.screen === 'match') e.preventDefault();
    });
    target.addEventListener('keyup', (e) => this.keys.delete(e.code));
    target.addEventListener('blur', () => this.keys.clear());
  }

  consumePressed(): string[] {
    const p = this.pressed;
    this.pressed = [];
    return p;
  }

  private k(...codes: string[]): boolean {
    return codes.some((c) => this.keys.has(c));
  }

  read(): PadInput {
    let mx = 0;
    let my = 0;
    if (this.k('ArrowLeft', 'KeyA', 'KeyQ')) mx -= 1;
    if (this.k('ArrowRight', 'KeyD')) mx += 1;
    if (this.k('ArrowUp', 'KeyW', 'KeyZ')) my -= 1;
    if (this.k('ArrowDown', 'KeyS')) my += 1;
    const out: PadInput = {
      mx,
      my,
      shoot: this.k('KeyK', 'Enter', 'NumpadEnter'),
      pass: this.k('KeyJ', 'Space'),
      lob: this.k('KeyL'),
      sprint: this.k('ShiftLeft', 'ShiftRight'),
    };
    const pad = readGamepad();
    if (pad) {
      if (Math.hypot(pad.mx, pad.my) > 0.2 || pad.shoot || pad.pass || pad.lob) this.lastDevice = 'manette';
      merge(out, pad);
    }
    if (Math.hypot(this.touch.mx, this.touch.my) > 0 || this.touch.shoot || this.touch.pass || this.touch.lob) this.lastDevice = 'tactile';
    merge(out, this.touch);
    const m = Math.hypot(out.mx, out.my);
    if (m > 1) {
      out.mx /= m;
      out.my /= m;
    }
    return out;
  }

  reset(): void {
    this.keys.clear();
    this.touch = { mx: 0, my: 0, shoot: false, pass: false, lob: false, sprint: false };
  }
}

function merge(a: PadInput, b: PadInput): void {
  if (Math.hypot(b.mx, b.my) > Math.hypot(a.mx, a.my)) {
    a.mx = b.mx;
    a.my = b.my;
  }
  a.shoot ||= b.shoot;
  a.pass ||= b.pass;
  a.lob ||= b.lob;
  a.sprint ||= b.sprint;
}

/** Lecture de la première manette connectée (A passe, B/X tir, Y lob, gâchettes sprint). */
export function readGamepad(): PadInput | null {
  const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
  for (const g of pads) {
    if (!g) continue;
    const ax = (i: number): number => {
      const v = g.axes[i] ?? 0;
      return Math.abs(v) < 0.18 ? 0 : v;
    };
    const b = (i: number): boolean => !!g.buttons[i]?.pressed;
    let mx = ax(0);
    let my = ax(1);
    if (b(14)) mx = -1;
    if (b(15)) mx = 1;
    if (b(12)) my = -1;
    if (b(13)) my = 1;
    return { mx, my, pass: b(0), shoot: b(1) || b(2), lob: b(3), sprint: b(5) || b(7) || b(4) || b(6) };
  }
  return null;
}
