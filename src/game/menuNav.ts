import { isEditable } from '../input/input';
import { PadMenu, type PadCommand } from '../input/padMenu';
import { moveFocus, preferredFocus, trapTab, type Dir } from '../ui/nav';
import type { App } from './app';
import type { MatchRunner } from './matchRunner';

/** Ce que la navigation attend du jeu. */
export interface NavHooks {
  /** Match en cours, s'il y en a un. */
  runner(): MatchRunner | null;
  /** « Retour » (Échap, B) : même règle que le bouton retour du téléphone, sans quitter le jeu. */
  back(): void;
}

const ARROWS: Record<string, Dir> = { ArrowUp: 'haut', ArrowDown: 'bas', ArrowLeft: 'gauche', ArrowRight: 'droite' };
/** Touches qui montrent que le joueur navigue sans souris. */
const NAV_KEYS = new Set(['Tab', 'Enter', 'NumpadEnter', 'Space', 'Escape', 'Backspace', ...Object.keys(ARROWS)]);

/** Match en cours, ni en pause ni terminé : les menus n'ont pas la main. */
function playing(r: MatchRunner | null): boolean {
  return !!r && document.body.dataset.screen === 'match' && !r.isPaused && r.state.phase !== 'fulltime';
}

/**
 * Clavier et manette dans les menus. Clavier : flèches entre les boutons, Échap ou Retour arrière
 * pour revenir, Tab tenu dans la pause. Manette : croix ou stick, A valide, B revient, Start met
 * en pause ou reprend. En plein match, seuls Start (manette) et Échap/P (gérés par le match) comptent.
 */
export function installMenuNav(app: App, hooks: NavHooks, win: Window = window): () => void {
  const root = app.root;
  win.addEventListener('pointerdown', () => (app.navMode = false), true);
  win.addEventListener('keydown', (e) => {
    if (NAV_KEYS.has(e.code) || e.key === 'Tab') app.navMode = true;
    if (e.key === 'Tab') {
      if (trapTab(root, e.shiftKey)) e.preventDefault();
      return;
    }
    const editable = isEditable(e.target);
    // Entrée ou Espace tenus (un tir chargé à la fin du match) ne valident pas le bouton de
    // l'écran suivant : seul un nouvel appui compte.
    if (e.repeat && !editable && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      return;
    }
    const screen = document.body.dataset.screen;
    // En match, Échap et P appartiennent au match (pause et reprise).
    if (screen === 'match') {
      if (playing(hooks.runner())) return;
      const d = ARROWS[e.code];
      if (d && moveFocus(root, d)) e.preventDefault();
      return;
    }
    if (e.code === 'Escape' || (e.code === 'Backspace' && !editable)) {
      e.preventDefault();
      hooks.back();
      return;
    }
    const d = ARROWS[e.code];
    if (!d || editable) return;
    // Un curseur de volume garde gauche et droite pour lui.
    const t = e.target as HTMLElement | null;
    if (t instanceof HTMLInputElement && t.type === 'range' && (d === 'gauche' || d === 'droite')) return;
    if (moveFocus(root, d)) e.preventDefault();
  });

  // Manette : boucle active seulement quand une manette est branchée.
  const pad = new PadMenu();
  let raf = 0;
  const pads = (): ArrayLike<Gamepad | null> => app.input.getPads();
  const anyPad = (): boolean => {
    const p = pads();
    for (let i = 0; i < p.length; i++) if (p[i]) return true;
    return false;
  };
  const loop = (t: number): void => {
    raf = 0;
    if (!anyPad()) return;
    const cmds = pad.poll(pads(), t);
    for (let i = 0; i < cmds.length; i++) padCommand(cmds[i]!);
    raf = win.requestAnimationFrame(loop);
  };
  const padCommand = (c: PadCommand): void => {
    app.navMode = true;
    const r = hooks.runner();
    if (document.body.dataset.screen === 'match' && r) {
      if (playing(r)) {
        if (c === 'start') r.setPaused(true);
        return;
      }
      if (r.state.phase === 'fulltime') return;
      if (c === 'start' || c === 'retour') {
        r.setPaused(false);
        return;
      }
    }
    if (c === 'retour') hooks.back();
    else if (c === 'valider') activate();
    else if (c !== 'start' && !nudgeRange(c)) moveFocus(root, c);
  };
  /** Gauche et droite règlent le curseur de volume qui a le focus. */
  const nudgeRange = (c: Dir): boolean => {
    const el = document.activeElement;
    if (!(el instanceof HTMLInputElement) || el.type !== 'range' || (c !== 'gauche' && c !== 'droite')) return false;
    if (c === 'gauche') el.stepDown();
    else el.stepUp();
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  };
  const activate = (): void => {
    const cur = document.activeElement as HTMLElement | null;
    if (!cur || cur === document.body || !root.contains(cur)) {
      preferredFocus(root)?.focus();
      return;
    }
    cur.click();
  };
  const wake = (): void => {
    if (raf || !anyPad()) return;
    // Le bouton qui a réveillé la manette ne compte pas : il faut l'avoir relâché.
    pad.forget();
    raf = win.requestAnimationFrame(loop);
  };
  win.addEventListener('gamepadconnected', wake);
  // Certains navigateurs ne signalent la manette qu'après un appui : on regarde aussi au focus.
  win.addEventListener('focus', wake);
  wake();
  return wake;
}
