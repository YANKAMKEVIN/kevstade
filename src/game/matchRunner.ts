import { PHYS } from '../match/constants';
import { createMatch, matchMinute, stepMatch } from '../match/engine';
import type { MatchConfig, MatchState, Side, TeamSetup } from '../match/types';
import { MatchRenderer } from '../render/renderer';
import type { StadiumTheme } from '../render/theme';
import { isTouchDevice, mountTouchControls } from '../input/touch';
import { esc } from '../ui/dom';
import { FrameStats } from './frameStats';
import { guideStep, isGesture, type GuideContext } from './guide';
import { GuideOverlay } from '../ui/guide';
import type { App } from './app';

export interface MatchSetupOpts {
  home: TeamSetup;
  away: TeamSetup;
  /** Camp humain (0 = équipe de gauche qui attaque vers la droite). */
  humanSide: Side | null;
  knockout: boolean;
  theme: StadiumTheme;
  label: string;
  crowd: number;
  onEnd: (s: MatchState) => void;
}

export const HALF_SECONDS = { court: 100, normal: 160, long: 250 } as const;

/** Boucle de match : pas fixe, rendu à chaque image, HUD DOM, pause, contrôles tactiles. */
export class MatchRunner {
  state: MatchState;
  private renderer: MatchRenderer;
  private raf = 0;
  private last = 0;
  private acc = 0;
  private paused = false;
  private ended = false;
  private unmountTouch: (() => void) | null = null;
  private bannerTimer = 0;
  private fpsFrames = 0;
  private fpsTime = 0;
  private lowFps = 0;
  /** Le bot de test peut laisser l'IA jouer à la place de l'humain. */
  auto = false;
  timeScale = 1;
  private hud: Record<string, HTMLElement> = {};
  /** Coût de chaque image (simulation + rendu + HUD), lu par les tests de performance. */
  readonly stats = new FrameStats();
  /** Qualité réduite par la qualité automatique (téléphone qui peine). */
  degraded = false;
  /** Main fantôme du tout premier match au doigt (null une fois le premier geste fait). */
  private guide: GuideOverlay | null = null;
  private readonly guideCtx: GuideContext = { done: false, touch: true, auto: false };

  constructor(
    private app: App,
    canvas: HTMLCanvasElement,
    private opts: MatchSetupOpts,
  ) {
    const cfg: MatchConfig = {
      halfSeconds: HALF_SECONDS[app.settings.matchLength],
      seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0,
      humanSide: opts.humanSide,
      knockout: opts.knockout,
    };
    this.state = createMatch(opts.home, opts.away, cfg);
    const q = app.settings.quality;
    this.renderer = new MatchRenderer(canvas, { maxDpr: q === 'basse' ? 1 : q === 'haute' ? 2.5 : 2, showRadar: true });
    this.renderer.setup(this.state, opts.theme);
  }

  start(): void {
    const s = this.state;
    const [a, b] = s.teams;
    // Rien de ce qui a été appuyé dans les menus (ni le A ou l'Entrée du coup d'envoi) ne passe au match.
    this.app.input.reset();
    this.app.sound.stopMusic();
    this.app.show('match', () => `
      <div class="hud" data-testid="hud">
        <div class="hud__score">
          <div class="hud__team hud__team--a"><span class="kit" style="background:${a.kit.primary}"></span>${esc(a.short)}</div>
          <div class="hud__goals"><span data-h="sa">0</span><span class="hud__tiret">-</span><span data-h="sb">0</span></div>
          <div class="hud__team hud__team--b">${esc(b.short)}<span class="kit" style="background:${b.kit.primary}"></span></div>
          <div class="hud__clock" data-h="clock">0'</div>
        </div>
        <div class="hud__eclair hud__eclair--a">ÉCLAIR<div class="gauge" data-h="ga"><i></i></div></div>
        <div class="hud__eclair hud__eclair--b">ÉCLAIR<div class="gauge" data-h="gb"><i></i></div></div>
        <div class="hud__banner" data-h="banner"></div>
        ${this.opts.humanSide !== null && !isTouchDevice() ? '<div class="hud__help">ZQSD/flèches · J passe · K tir (maintenir) · L lob · Maj sprint · Échap pause</div>' : ''}
        ${this.app.settings.showFps ? '<div class="hud__fps" data-h="fps"></div>' : ''}
      </div>
      <button class="hud__pause" data-act="pause" aria-label="Pause" data-testid="pause">❚❚</button>
      <div class="rotate-hint">Tourne ton téléphone<br>à l'horizontale ⟳</div>
      <div data-h="overlay"></div>`);
    for (const el of this.app.root.querySelectorAll<HTMLElement>('[data-h]')) this.hud[el.dataset.h!] = el;
    if (isTouchDevice() && this.opts.humanSide !== null) {
      this.unmountTouch = mountTouchControls(this.app.root, this.app.input, this.app.settings.leftHanded);
      if (!this.app.settings.guideDone) this.guide = new GuideOverlay(this.app.root);
    }
    this.app.on('pause', () => this.setPaused(!this.paused));
    this.app.on('resume', () => this.setPaused(false));
    this.app.on('sim-rest', () => this.simulateRest());
    this.renderer.resize();
    this.onResize = this.onResize.bind(this);
    window.addEventListener('resize', this.onResize);
    this.app.sound.startCrowd(this.opts.crowd);
    this.app.sound.whistle();
    this.banner(this.opts.label, 'COUP D\'ENVOI', 1600);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  /** Boucle liée une seule fois : pas de nouvelle fermeture à chaque image. */
  private readonly tick = (t: number): void => this.frame(t);

  private onResize(): void {
    this.renderer.resize();
  }

  get isPaused(): boolean {
    return this.paused;
  }

  setPaused(p: boolean): void {
    if (this.ended) return;
    this.paused = p;
    this.app.input.reset();
    const o = this.hud.overlay;
    if (!o) return;
    o.innerHTML = p
      ? `<div class="overlay"><div class="panel pause" role="dialog" aria-modal="true" aria-labelledby="pause-title"><h2 class="h1 pause__titre" id="pause-title">PAUSE</h2>
          <button class="btn" data-act="resume" data-testid="resume">REPRENDRE</button>
          <button class="btn btn--blanc" data-act="sim-rest" data-testid="sim-rest">SIMULER LA FIN DU MATCH</button>
          <p class="small muted">${this.opts.humanSide !== null ? 'Clavier : ZQSD · J passe · K tir · L lob · Maj sprint' : ''}</p></div></div>`
      : '';
    // Focus : sur REPRENDRE pendant la pause (clavier), puis rendu au jeu à la reprise. Sinon le
    // bouton ❚❚ cliqué à la souris garde le focus et la touche de tir (Entrée) le « clique » :
    // chaque tir remettait le match en pause.
    if (p) o.querySelector<HTMLElement>('[data-act="resume"]')?.focus({ preventScroll: true });
    else {
      const active = document.activeElement as HTMLElement | null;
      if (active && this.app.root.contains(active)) active.blur();
    }
  }

  /** Termine le match instantanément, l'IA jouant pour les deux camps. */
  simulateRest(): void {
    this.paused = false;
    this.auto = true;
    let n = 0;
    while (this.state.phase !== 'fulltime' && n++ < 400000) stepMatch(this.state, null);
    this.finish();
  }

  private frame(t: number): void {
    if (this.ended) return;
    const t0 = performance.now();
    const dt = Math.min(0.1, (t - this.last) / 1000);
    this.last = t;
    this.trackFps(dt);
    for (const code of this.app.input.consumePressed()) if (code === 'Escape' || code === 'KeyP') this.setPaused(!this.paused);
    if (!this.paused) {
      this.acc += dt * this.timeScale;
      let steps = 0;
      while (this.acc >= PHYS.dt && steps++ < 240) {
        this.acc -= PHYS.dt;
        const human = this.auto || this.state.config.humanSide === null ? null : this.app.input.read();
        if (human && this.guide && isGesture(human)) this.guideLearned();
        stepMatch(this.state, human);
        this.handleEvents();
        if (this.state.phase === 'fulltime') break;
      }
    }
    const s = this.state;
    if (this.guide) {
      this.guideCtx.auto = this.auto;
      this.guide.show(this.paused ? null : guideStep(s, this.guideCtx));
    }
    this.renderer.render(s, this.paused ? 0 : dt, s.config.humanSide !== null && !this.auto ? s.controlled : null);
    this.updateHud();
    if (s.phase === 'fulltime' && !this.ended) {
      this.bannerTimer += dt;
      if (this.bannerTimer > 1.6 || this.timeScale > 1) this.finish();
    }
    this.stats.record(performance.now() - t0);
    this.raf = requestAnimationFrame(this.tick);
  }

  /** Premier geste fait : la main s'efface et ne reviendra plus sur cet appareil. */
  private guideLearned(): void {
    this.guide?.remove();
    this.guide = null;
    this.app.settings.guideDone = true;
    this.app.saveSettings();
  }

  private trackFps(dt: number): void {
    this.fpsFrames++;
    this.fpsTime += dt;
    if (this.fpsTime < 1) return;
    const fps = this.fpsFrames / this.fpsTime;
    if (this.hud.fps) this.hud.fps.textContent = `${Math.round(fps)} i/s`;
    // Qualité automatique : on baisse la résolution si le téléphone peine.
    if (this.app.settings.quality === 'auto') {
      this.lowFps = fps < 45 ? this.lowFps + 1 : 0;
      if (this.lowFps >= 2) {
        this.renderer.setQuality(1);
        this.degraded = true;
        this.lowFps = -100;
      }
    }
    this.fpsFrames = 0;
    this.fpsTime = 0;
  }

  private handleEvents(): void {
    const s = this.state;
    const snd = this.app.sound;
    this.renderer.onEvents(s, s.events);
    for (const e of s.events) {
      switch (e.type) {
        case 'kick':
          if (e.eclair) snd.eclair();
          else snd.kick(e.power);
          break;
        case 'pass':
          snd.pass();
          break;
        case 'goal': {
          snd.goal();
          snd.crowdIntensity(1, this.opts.crowd);
          const g = s.goals[s.goals.length - 1]!;
          this.banner(e.eclair ? 'BUT ÉCLAIR !' : 'BUT !', `${g.scorerName} · ${g.minute}'`, 2400);
          if (this.app.settings.vibration && navigator.vibrate) navigator.vibrate([40, 40, 80]);
          setTimeout(() => snd.crowdIntensity(0, this.opts.crowd), 2600);
          break;
        }
        case 'save':
          snd.save();
          break;
        case 'post':
          snd.post();
          break;
        case 'tackle':
          if (e.success) snd.tackle();
          break;
        case 'whistle':
          snd.whistle(e.kind !== 'start');
          if (e.kind === 'half') this.banner(s.half === 3 ? 'PROLONGATION' : 'MI-TEMPS', s.half === 3 ? 'But en or' : `${s.score[0]} - ${s.score[1]}`, 1600);
          if (e.kind === 'end') this.banner('FIN DU MATCH', s.shootout ? `Tirs au but : ${s.shootout[0]} - ${s.shootout[1]}` : `${s.score[0]} - ${s.score[1]}`, 1800);
          break;
        case 'eclair-ready':
          if (e.side === s.config.humanSide) this.banner('ÉCLAIR PRÊT', 'Frappe chargée = tir Éclair', 1100);
          break;
      }
    }
  }

  private banner(title: string, sub: string, ms: number): void {
    const b = this.hud.banner;
    if (!b) return;
    b.innerHTML = `${esc(title)}<small>${esc(sub)}</small>`;
    b.classList.add('show');
    window.clearTimeout(this.bannerTimeout);
    this.bannerTimeout = window.setTimeout(() => b.classList.remove('show'), ms / Math.max(1, this.timeScale));
  }
  private bannerTimeout = 0;

  /** Dernières valeurs affichées : le DOM n'est touché que lorsqu'elles changent. */
  private shown = { sa: -1, sb: -1, minute: -2, ga: -1, gb: -1 };

  private updateHud(): void {
    const s = this.state;
    const h = this.hud;
    const sh = this.shown;
    if (h.sa && sh.sa !== s.score[0]) h.sa.textContent = String((sh.sa = s.score[0]));
    if (h.sb && sh.sb !== s.score[1]) h.sb.textContent = String((sh.sb = s.score[1]));
    const minute = s.phase === 'halftime' ? -1 : matchMinute(s);
    if (h.clock && sh.minute !== minute) h.clock.textContent = (sh.minute = minute) < 0 ? 'MT' : `${minute}'`;
    this.gauge(h.ga, 0, 'ga');
    this.gauge(h.gb, 1, 'gb');
  }

  private gauge(g: HTMLElement | undefined, side: 0 | 1, key: 'ga' | 'gb'): void {
    const pct = Math.round(this.state.eclair[side] * 100);
    if (!g || this.shown[key] === pct) return;
    this.shown[key] = pct;
    (g.firstElementChild as HTMLElement).style.transform = `scaleX(${pct / 100})`;
    g.classList.toggle('full', pct >= 100);
  }

  private finish(): void {
    if (this.ended) return;
    this.ended = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    this.guide?.remove();
    this.unmountTouch?.();
    this.app.input.reset();
    this.app.sound.stopCrowd();
    this.opts.onEnd(this.state);
  }

  destroy(): void {
    this.ended = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    this.guide?.remove();
    this.unmountTouch?.();
    this.app.sound.stopCrowd();
  }
}
