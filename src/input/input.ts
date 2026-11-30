import { hypot } from '../core/vec';
import type { PadInput } from '../match/types';

/** Fusionne clavier, manette et commandes tactiles en une seule entrée de match. */
const SCROLL_KEYS = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const NO_PRESSES: readonly string[] = Object.freeze([]);

/** Fusionne clavier, manette et commandes tactiles en une seule entrée de match. */
export class InputHub {
  private keys = new Set<string>();
  touch: PadInput = { mx: 0, my: 0, shoot: false, pass: false, lob: false, sprint: false };
  /** Appuis ponctuels (menus, pause) consommés par l'interface. */
  private pressed: string[] = [];
  lastDevice: 'clavier' | 'manette' | 'tactile' = 'clavier';
  /** Entrée fusionnée, réécrite à chaque lecture (aucune allocation par image). */
  private out: PadInput = { mx: 0, my: 0, shoot: false, pass: false, lob: false, sprint: false };
  private pad: PadInput = { mx: 0, my: 0, shoot: false, pass: false, lob: false, sprint: false };
  /** Boutons de manette ignorés jusqu'à leur relâchement (voir reset). */
  private padMuted = false;
  /** Source des manettes (remplaçable dans les tests). */
  getPads: () => ArrayLike<Gamepad | null> = defaultPads;

  constructor(target: Window = window) {
    target.addEventListener('keydown', (e) => {
      // Ce qu'on tape dans un champ (nom de l'entraîneur, texte d'import) n'est pas une commande.
      if (e.repeat || isEditable(e.target)) return;
      this.keys.add(e.code);
      this.lastDevice = 'clavier';
      if (document.body.dataset.screen !== 'match') return;
      // Les appuis ponctuels ne comptent qu'en match : avant, un Échap ou un P tapé dans les menus
      // (« Pierre » comme nom d'entraîneur) attendait dans la file et mettait en pause dès le coup d'envoi.
      this.pressed.push(e.code);
      if (SCROLL_KEYS.has(e.code)) e.preventDefault();
    });
    target.addEventListener('keyup', (e) => this.keys.delete(e.code));
    target.addEventListener('blur', () => this.keys.clear());
  }

  /** Appuis depuis le dernier appel (tableau vide partagé s'il n'y en a pas : rien n'est alloué). */
  consumePressed(): readonly string[] {
    if (this.pressed.length === 0) return NO_PRESSES;
    const p = this.pressed;
    this.pressed = [];
    return p;
  }

  /**
   * Entrée fusionnée de l'image. L'objet renvoyé est réutilisé à la lecture suivante :
   * le copier pour le garder (le moteur ne garde que des copies champ par champ).
   */
  read(): PadInput {
    const k = this.keys;
    let mx = 0;
    let my = 0;
    if (k.has('ArrowLeft') || k.has('KeyA') || k.has('KeyQ')) mx -= 1;
    if (k.has('ArrowRight') || k.has('KeyD')) mx += 1;
    if (k.has('ArrowUp') || k.has('KeyW') || k.has('KeyZ')) my -= 1;
    if (k.has('ArrowDown') || k.has('KeyS')) my += 1;
    const out = this.out;
    out.mx = mx;
    out.my = my;
    out.shoot = k.has('KeyK') || k.has('Enter') || k.has('NumpadEnter');
    out.pass = k.has('KeyJ') || k.has('Space');
    out.lob = k.has('KeyL');
    out.sprint = k.has('ShiftLeft') || k.has('ShiftRight');
    const pad = readGamepadInto(this.pad, this.getPads());
    if (pad && this.padMuted) {
      if (pad.shoot || pad.pass || pad.lob) pad.shoot = pad.pass = pad.lob = false;
      else this.padMuted = false;
    }
    if (pad) {
      if (hypot(pad.mx, pad.my) > 0.2 || pad.shoot || pad.pass || pad.lob) this.lastDevice = 'manette';
      merge(out, pad);
    }
    if (hypot(this.touch.mx, this.touch.my) > 0 || this.touch.shoot || this.touch.pass || this.touch.lob) this.lastDevice = 'tactile';
    merge(out, this.touch);
    const m = hypot(out.mx, out.my);
    if (m > 1) {
      out.mx /= m;
      out.my /= m;
    }
    return out;
  }

  /**
   * Oublie touches tenues et appuis en attente (coup d'envoi, pause, reprise). Les boutons de la
   * manette encore enfoncés sont ignorés jusqu'à leur relâchement : le A qui valide REPRENDRE ne
   * doit pas devenir une passe.
   */
  reset(): void {
    this.keys.clear();
    this.pressed.length = 0;
    this.padMuted = true;
    const t = this.touch;
    t.mx = 0;
    t.my = 0;
    t.shoot = false;
    t.pass = false;
    t.lob = false;
    t.sprint = false;
  }
}

/** Vrai pour un champ où l'on écrit (les touches y sont du texte, pas des commandes). */
export function isEditable(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  if (!el || typeof el.tagName !== 'string') return false;
  if (el.isContentEditable) return true;
  if (el.tagName === 'TEXTAREA') return true;
  return el.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button'].includes((el as HTMLInputElement).type);
}

const EMPTY_PADS: ArrayLike<Gamepad | null> = Object.freeze([]);
function defaultPads(): ArrayLike<Gamepad | null> {
  return typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : EMPTY_PADS;
}

export function merge(a: PadInput, b: PadInput): void {
  if (hypot(b.mx, b.my) > hypot(a.mx, a.my)) {
    a.mx = b.mx;
    a.my = b.my;
  }
  a.shoot ||= b.shoot;
  a.pass ||= b.pass;
  a.lob ||= b.lob;
  a.sprint ||= b.sprint;
}

const axis = (g: Gamepad, i: number): number => {
  const v = g.axes[i] ?? 0;
  return Math.abs(v) < 0.18 ? 0 : v;
};
const button = (g: Gamepad, i: number): boolean => !!g.buttons[i]?.pressed;

/** Lecture de la première manette connectée (A passe, B/X tir, Y lob, gâchettes sprint). */
export function readGamepad(): PadInput | null {
  return readGamepadInto({ mx: 0, my: 0, shoot: false, pass: false, lob: false, sprint: false }, defaultPads());
}

/** Variante sans allocation : écrit la première manette connectée dans `out`, ou renvoie null. */
export function readGamepadInto(out: PadInput, pads: ArrayLike<Gamepad | null>): PadInput | null {
  for (let i = 0; i < pads.length; i++) {
    const g = pads[i];
    if (!g) continue;
    let mx = axis(g, 0);
    let my = axis(g, 1);
    if (button(g, 14)) mx = -1;
    if (button(g, 15)) mx = 1;
    if (button(g, 12)) my = -1;
    if (button(g, 13)) my = 1;
    out.mx = mx;
    out.my = my;
    out.pass = button(g, 0);
    out.shoot = button(g, 1) || button(g, 2);
    out.lob = button(g, 3);
    out.sprint = button(g, 5) || button(g, 7) || button(g, 4) || button(g, 6);
    return out;
  }
  return null;
}
