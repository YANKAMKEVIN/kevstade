import { GUIDE_TEXT, HAND_PATH, type GuideTarget } from '../game/guide';

/**
 * Main fantôme du premier match (DOM) : elle désigne la cible que choisit `guideStep`, éclaire cette
 * cible et assombrit le reste avec `filter` (une animation d'entrée en `both` écraserait `opacity`).
 * Elle ne prend aucun toucher (`pointer-events: none`) : on joue « à travers » la main.
 * Le DOM n'est touché que lorsque la cible change, jamais à chaque image.
 */
export class GuideOverlay {
  private readonly el: HTMLElement;
  private readonly bubble: HTMLElement;
  private current: GuideTarget | null = null;

  constructor(private readonly root: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'guide';
    this.el.dataset.testid = 'guide';
    this.el.hidden = true;
    this.el.innerHTML = `<svg class="guide__hand" viewBox="0 0 64 64" aria-hidden="true"><path d="${HAND_PATH}"/></svg><p class="guide__bulle" role="status"></p>`;
    this.bubble = this.el.querySelector('.guide__bulle')!;
    root.appendChild(this.el);
    this.place = this.place.bind(this);
    window.addEventListener('resize', this.place);
  }

  /** Cible désignée à cette image (null : rien à montrer pour l'instant). */
  show(target: GuideTarget | null): void {
    if (target === this.current) return;
    this.current = target;
    const touch = this.root.querySelector<HTMLElement>('.touch');
    this.root.querySelector('.guide-target')?.classList.remove('guide-target');
    document.body.classList.toggle('guide-on', !!target);
    if (touch) {
      if (target) touch.dataset.guide = target;
      else delete touch.dataset.guide;
    }
    this.el.hidden = !target;
    if (!target) return;
    this.el.dataset.target = target;
    this.bubble.textContent = GUIDE_TEXT[target];
    this.targetEl()?.classList.add('guide-target');
    this.place();
  }

  private targetEl(): HTMLElement | null {
    if (this.current === 'stick') return this.root.querySelector<HTMLElement>('.touch__stick');
    if (this.current === 'passe') return this.root.querySelector<HTMLElement>('.tb--passe');
    return null;
  }

  /** Pose la main au centre de la cible (à l'affichage et quand l'écran tourne). */
  private place(): void {
    const t = this.targetEl();
    if (!t) return;
    const r = t.getBoundingClientRect();
    const host = this.root.getBoundingClientRect();
    const x = r.left + r.width / 2 - host.left;
    const y = r.top + r.height / 2 - host.top;
    this.el.style.setProperty('--gx', `${Math.round(x)}px`);
    this.el.style.setProperty('--gy', `${Math.round(y)}px`);
    // La bulle se place du côté le plus dégagé de l'écran.
    this.el.classList.toggle('guide--droite', x > host.width / 2);
  }

  remove(): void {
    this.show(null);
    window.removeEventListener('resize', this.place);
    this.el.remove();
  }
}
