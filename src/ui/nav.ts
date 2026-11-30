/**
 * Navigation sans souris dans l'interface : focus déplacé par direction (flèches, croix ou stick
 * de la manette), focus gardé quand un écran se redessine, Tab tenu dans une fenêtre modale.
 * Le choix de la cible (pickInDirection) est pur et testé sous Node.
 */
export type Dir = 'haut' | 'bas' | 'gauche' | 'droite';

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Indice du rectangle le plus proche dans la direction voulue, ou -1. Une cible doit commencer
 * au-delà du centre de départ (deux cartes d'une même rangée de hauteurs différentes ne sont pas
 * « l'une sous l'autre ») ; on pénalise l'écart sur l'autre axe pour rester dans la même ligne
 * (ou colonne) plutôt que de sauter en diagonale.
 */
export function pickInDirection(from: Rect, rects: readonly Rect[], dir: Dir): number {
  const cx = (from.left + from.right) / 2;
  const cy = (from.top + from.bottom) / 2;
  let best = -1;
  let bestScore = Infinity;
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i]!;
    const rx = (r.left + r.right) / 2;
    const ry = (r.top + r.bottom) / 2;
    let along: number;
    let across: number;
    if (dir === 'bas' || dir === 'haut') {
      along = dir === 'bas' ? ry - cy : cy - ry;
      // Recouvrement horizontal : même colonne, aucun écart.
      across = Math.max(0, r.left - from.right, from.left - r.right);
      if (dir === 'bas' ? r.top < cy : r.bottom > cy) continue;
    } else {
      along = dir === 'droite' ? rx - cx : cx - rx;
      across = Math.max(0, r.top - from.bottom, from.top - r.bottom);
      if (dir === 'droite' ? r.left < cx : r.right > cx) continue;
    }
    const score = along + across * 3;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best;
}

const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** La fenêtre modale ouverte (pause), sinon tout l'écran. */
export function navScope(root: HTMLElement): HTMLElement {
  return root.querySelector<HTMLElement>('[aria-modal="true"]') ?? root;
}

/** Éléments atteignables et visibles, dans l'ordre du document. */
export function focusables(scope: HTMLElement): HTMLElement[] {
  const out: HTMLElement[] = [];
  for (const el of scope.querySelectorAll<HTMLElement>(FOCUSABLE)) {
    if (el.closest('[aria-hidden="true"], [inert]')) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    if (getComputedStyle(el).visibility === 'hidden') continue;
    out.push(el);
  }
  return out;
}

/** Ce qu'on focalise en arrivant sur un écran : action principale, onglet ouvert, sinon le premier. */
export function preferredFocus(root: HTMLElement): HTMLElement | null {
  const scope = navScope(root);
  const list = focusables(scope);
  for (const sel of ['[data-autofocus]', '.btn--big', '.tab.on', '.card']) {
    const el = list.find((e) => e.matches(sel));
    if (el) return el;
  }
  return list[0] ?? null;
}

/** Déplace le focus dans une direction. Faux si rien ne s'y trouve (le défilement peut alors agir). */
export function moveFocus(root: HTMLElement, dir: Dir): boolean {
  const scope = navScope(root);
  const list = focusables(scope);
  const cur = document.activeElement as HTMLElement | null;
  if (!cur || !list.includes(cur)) {
    const first = preferredFocus(root);
    first?.focus();
    first?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return !!first;
  }
  const others = list.filter((e) => e !== cur);
  const i = pickInDirection(cur.getBoundingClientRect(), others.map((e) => e.getBoundingClientRect()), dir);
  const next = others[i];
  if (!next) return false;
  next.focus();
  next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  return true;
}

/** Garde Tab et Maj+Tab dans la fenêtre modale ouverte. Vrai si l'appui a été pris en charge. */
export function trapTab(root: HTMLElement, back: boolean): boolean {
  const modal = root.querySelector<HTMLElement>('[aria-modal="true"]');
  if (!modal) return false;
  const list = focusables(modal);
  if (!list.length) return false;
  const i = list.indexOf(document.activeElement as HTMLElement);
  const next = i < 0 ? list[0]! : list[(i + (back ? -1 : 1) + list.length) % list.length]!;
  next.focus();
  return true;
}

/** Identité d'un élément d'après ses attributs data-* (stable d'un rendu à l'autre). */
export function focusKey(el: HTMLElement): string {
  const d = el.dataset;
  return Object.keys(d)
    .sort()
    .map((k) => `${k}=${d[k]}`)
    .join('|');
}

/** Ce qui avait le focus avant de redessiner l'écran. */
export interface FocusMemo {
  key: string;
  index: number;
}

export function rememberFocus(root: HTMLElement): FocusMemo | null {
  const el = document.activeElement as HTMLElement | null;
  if (!el || el === root || !root.contains(el)) return null;
  return { key: focusKey(el), index: focusables(navScope(root)).indexOf(el) };
}

/** Remet le focus sur le même élément redessiné (même data-*), sinon à la même place. */
export function restoreFocus(root: HTMLElement, memo: FocusMemo): void {
  const list = focusables(navScope(root));
  const el = (memo.key ? list.find((e) => focusKey(e) === memo.key) : undefined) ?? list[Math.min(Math.max(memo.index, 0), list.length - 1)];
  el?.focus({ preventScroll: true });
}
