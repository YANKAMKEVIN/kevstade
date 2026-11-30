/**
 * Manette dans les menus : transforme l'état des boutons et du stick, lu à chaque image, en
 * commandes ponctuelles (front montant), avec répétition quand une direction reste tenue.
 * Pur et sans DOM : testé sous Node avec de fausses manettes.
 */
export type PadCommand = 'haut' | 'bas' | 'gauche' | 'droite' | 'valider' | 'retour' | 'start';

/** Boutons de la disposition standard : A, B, Start, croix (haut, bas, gauche, droite). */
const BTN_A = 0;
const BTN_B = 1;
const BTN_START = 9;
const DIRS: readonly [PadCommand, number, number, number][] = [
  // commande, bouton de la croix, axe du stick, signe
  ['haut', 12, 1, -1],
  ['bas', 13, 1, 1],
  ['gauche', 14, 0, -1],
  ['droite', 15, 0, 1],
];
/** Le stick compte comme une direction au-delà de ce seuil (zone morte large : pas de dérive). */
export const STICK_SEUIL = 0.55;
/** Première répétition après ce délai, puis à ce rythme (millisecondes). */
export const REPET_DELAI = 380;
export const REPET_PAS = 140;

export class PadMenu {
  /** Boutons tenus à l'image précédente (A, B, Start). */
  private held = { a: true, b: true, start: true };
  /** Direction tenue et instant de la prochaine répétition. */
  private dir: PadCommand | null = null;
  private nextRepeat = 0;
  /** Commandes de l'image, réutilisées d'un appel à l'autre (aucune allocation par image). */
  private out: PadCommand[] = [];

  /**
   * Commandes nouvelles depuis la lecture précédente. Les boutons déjà enfoncés au premier appel
   * (ou après forget) sont ignorés jusqu'à leur relâchement. Le tableau rendu est réutilisé.
   */
  poll(pads: ArrayLike<Gamepad | null>, now: number): readonly PadCommand[] {
    const out = this.out;
    out.length = 0;
    let g: Gamepad | null = null;
    for (let i = 0; i < pads.length && !g; i++) g = pads[i] ?? null;
    const a = !!g && pressed(g, BTN_A);
    const b = !!g && pressed(g, BTN_B);
    const start = !!g && pressed(g, BTN_START);
    if (a && !this.held.a) out.push('valider');
    if (b && !this.held.b) out.push('retour');
    if (start && !this.held.start) out.push('start');
    this.held.a = a;
    this.held.b = b;
    this.held.start = start;

    const d = g ? direction(g) : null;
    if (d !== this.dir) {
      this.dir = d;
      this.nextRepeat = now + REPET_DELAI;
      if (d) out.push(d);
    } else if (d && now >= this.nextRepeat) {
      this.nextRepeat = now + REPET_PAS;
      out.push(d);
    }
    return out;
  }

  /** Considère tout comme tenu : rien ne compte avant d'avoir été relâché. */
  forget(): void {
    this.held.a = this.held.b = this.held.start = true;
  }
}

function pressed(g: Gamepad, i: number): boolean {
  return !!g.buttons[i]?.pressed;
}

/** Direction de la croix, sinon du stick gauche (axe dominant), sinon aucune. */
function direction(g: Gamepad): PadCommand | null {
  for (const [cmd, btn] of DIRS) if (pressed(g, btn)) return cmd;
  const x = g.axes[0] ?? 0;
  const y = g.axes[1] ?? 0;
  if (Math.max(Math.abs(x), Math.abs(y)) < STICK_SEUIL) return null;
  for (const [cmd, , axis, sign] of DIRS) {
    const v = axis === 0 ? x : y;
    const other = axis === 0 ? y : x;
    if (Math.sign(v) === sign && Math.abs(v) >= Math.abs(other)) return cmd;
  }
  return null;
}
