import { Sound } from '../audio/audio';
import type { CareerState } from '../career/types';
import { InputHub } from '../input/input';
import { SaveStore, browserStorage, type SaveData, type Settings } from '../save/save';
import { CREST_DEFS } from '../ui/crest';
import { setScreen, toast } from '../ui/dom';

export type Action = (el: HTMLElement, ev: Event) => void;

/**
 * Cœur de l'application : état global (sauvegarde, réglages), routage des écrans
 * et délégation des actions de l'interface (attributs data-act).
 */
export class App {
  readonly store = new SaveStore(browserStorage());
  readonly sound = new Sound();
  readonly input = new InputHub();
  readonly root: HTMLElement;
  settings: Settings;
  slot = -1;
  save: SaveData | null = null;
  private actions = new Map<string, Action>();
  private sessionStart = Date.now();
  /** Onglet courant du hub de carrière. */
  tab = 'accueil';
  /** Données temporaires d'écran (sélections, filtres). */
  ui: Record<string, unknown> = {};
  /** Fonction de rendu de l'écran courant (pour rafraîchir). */
  private current: (() => void) | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    this.settings = this.store.loadSettings();
    this.sound.setVolumes(this.settings.master, this.settings.music, this.settings.sfx);
    document.body.insertAdjacentHTML('beforeend', CREST_DEFS);
    root.addEventListener('click', (ev) => {
      const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]');
      if (!el) return;
      this.sound.unlock();
      const name = el.dataset.act!;
      const fn = this.actions.get(name);
      if (fn) {
        this.sound.click();
        fn(el, ev);
      }
    });
    root.addEventListener('change', (ev) => {
      const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-change]');
      if (!el) return;
      this.actions.get(el.dataset.change!)?.(el, ev);
    });
    // Un autre onglet a modifié les sauvegardes : on oublie les résumés en cache et on
    // redessine l'écran s'il les affiche. Une sauvegarde déclenche plusieurs événements
    // (principale + secours) : un seul rafraîchissement, regroupé.
    let pending = 0;
    window.addEventListener('storage', (ev) => {
      if (ev.key !== null && !ev.key.startsWith('kevstade.slot')) return;
      this.store.invalidate();
      window.clearTimeout(pending);
      pending = window.setTimeout(() => {
        const screen = document.body.dataset.screen;
        if (screen === 'title' || screen === 'slots') this.refresh();
      }, 60);
    });
    root.addEventListener('input', (ev) => {
      const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-input]');
      if (!el) return;
      this.actions.get(el.dataset.input!)?.(el, ev);
    });
  }

  on(name: string, fn: Action): void {
    this.actions.set(name, fn);
  }

  /** Affiche un écran HTML et mémorise comment le redessiner. */
  show(screen: string, render: () => string): void {
    this.current = () => {
      const scrollers = [...this.root.querySelectorAll<HTMLElement>('.screen')].map((e) => e.scrollTop);
      this.root.innerHTML = render();
      setScreen(screen);
      const s = this.root.querySelector<HTMLElement>('.screen');
      if (s && scrollers[0] && document.body.dataset.screen === screen) s.scrollTop = scrollers[0];
    };
    const prev = document.body.dataset.screen;
    this.root.innerHTML = render();
    setScreen(screen);
    if (prev !== screen) this.root.querySelector<HTMLElement>('.screen')?.scrollTo(0, 0);
  }

  refresh(): void {
    this.current?.();
  }

  get career(): CareerState {
    if (!this.save) throw new Error('Aucune carrière chargée');
    return this.save.career;
  }

  /** Enregistre la carrière dans son emplacement (temps de jeu inclus). */
  persist(): void {
    if (!this.save || this.slot < 0) return;
    const now = Date.now();
    this.save.playTime += Math.round((now - this.sessionStart) / 1000);
    this.sessionStart = now;
    if (!this.store.write(this.slot, this.save)) toast('Sauvegarde impossible : stockage plein', 'mauvaise');
  }

  saveSettings(): void {
    this.store.saveSettings(this.settings);
    this.sound.setVolumes(this.settings.master, this.settings.music, this.settings.sfx);
  }
}
