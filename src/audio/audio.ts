/** Sons synthétisés (Web Audio) : foule, sifflet, frappes, but, musique de menu. Aucun fichier audio. */
export class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private crowd: { src: AudioBufferSourceNode; gain: GainNode; filter: BiquadFilterNode } | null = null;
  private noise: AudioBuffer | null = null;
  private musicTimer: number | null = null;
  vol = { master: 0.8, music: 0.5, sfx: 0.8 };

  /** À appeler sur un geste de l'utilisateur (politique d'autoplay). */
  unlock(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
    } catch {
      return;
    }
    const c = this.ctx;
    this.master = c.createGain();
    this.sfxBus = c.createGain();
    this.musicBus = c.createGain();
    this.sfxBus.connect(this.master);
    this.musicBus.connect(this.master);
    this.master.connect(c.destination);
    const len = c.sampleRate * 2;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    let b = 0;
    for (let i = 0; i < len; i++) {
      b = 0.97 * b + 0.03 * (Math.random() * 2 - 1);
      d[i] = b * 6 + (Math.random() * 2 - 1) * 0.15;
    }
    this.applyVolumes();
  }

  /** Onglet caché : on suspend le contexte audio (batterie) ; on le reprend au retour. */
  setHidden(hidden: boolean): void {
    if (!this.ctx) return;
    void (hidden ? this.ctx.suspend() : this.ctx.resume()).catch(() => undefined);
  }

  setVolumes(master: number, music: number, sfx: number): void {
    this.vol = { master, music, sfx };
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.master || !this.sfxBus || !this.musicBus) return;
    this.master.gain.value = this.vol.master;
    this.sfxBus.gain.value = this.vol.sfx;
    this.musicBus.gain.value = this.vol.music * 0.5;
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0): void {
    const c = this.ctx;
    if (!c || !this.sfxBus) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private burst(dur: number, vol: number, freq: number, q = 1, delay = 0): void {
    const c = this.ctx;
    if (!c || !this.noise || !this.sfxBus) return;
    const t = c.currentTime + delay;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.08, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(this.sfxBus);
    s.start(t, Math.random());
    s.stop(t + dur + 0.05);
  }

  kick(power: number): void {
    this.tone(140 + power * 60, 0.12, 'sine', 0.5 + power * 0.4, -90);
    this.burst(0.06, 0.25 + power * 0.3, 1800, 0.8);
  }
  pass(): void {
    this.tone(220, 0.08, 'sine', 0.35, -100);
  }
  eclair(): void {
    this.burst(0.7, 0.8, 3200, 0.5);
    this.tone(880, 0.5, 'sawtooth', 0.18, -700);
    this.tone(1320, 0.3, 'square', 0.08, -1000, 0.05);
  }
  whistle(long = false): void {
    const reps = long ? 3 : 1;
    for (let i = 0; i < reps; i++) {
      this.tone(2650, long && i === reps - 1 ? 0.7 : 0.22, 'sine', 0.22, 60, i * 0.3);
      this.tone(2700, long && i === reps - 1 ? 0.7 : 0.22, 'square', 0.03, 40, i * 0.3);
    }
  }
  goal(): void {
    this.burst(2.8, 1.1, 700, 0.4);
    this.burst(2.2, 0.6, 1400, 0.6, 0.1);
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.18, 0, i * 0.09));
  }
  save(): void {
    this.burst(0.8, 0.5, 900, 0.5);
    this.tone(160, 0.15, 'sine', 0.4, -60);
  }
  post(): void {
    this.tone(1250, 0.6, 'triangle', 0.3, -30);
    this.tone(1870, 0.4, 'sine', 0.12, -40);
  }
  tackle(): void {
    this.burst(0.25, 0.35, 500, 0.7);
  }
  click(): void {
    this.tone(660, 0.05, 'square', 0.06);
  }
  confirm(): void {
    this.tone(660, 0.08, 'triangle', 0.15);
    this.tone(990, 0.12, 'triangle', 0.15, 0, 0.07);
  }
  error(): void {
    this.tone(200, 0.18, 'square', 0.08, -60);
  }

  /** Ambiance de stade continue ; l'intensité suit l'action. */
  startCrowd(level: number): void {
    const c = this.ctx;
    if (!c || !this.noise || !this.sfxBus || this.crowd) return;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 650;
    filter.Q.value = 0.35;
    const gain = c.createGain();
    gain.gain.value = 0.05 + level * 0.12;
    src.connect(filter).connect(gain).connect(this.sfxBus);
    src.start();
    this.crowd = { src, gain, filter };
  }

  crowdIntensity(v: number, base: number): void {
    if (!this.crowd || !this.ctx) return;
    const target = (0.05 + base * 0.12) * (1 + v * 2.5);
    this.crowd.gain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.3);
    this.crowd.filter.frequency.setTargetAtTime(600 + v * 500, this.ctx.currentTime, 0.3);
  }

  stopCrowd(): void {
    if (!this.crowd) return;
    try {
      this.crowd.src.stop();
    } catch {
      /* déjà arrêté */
    }
    this.crowd = null;
  }

  /** Boucle musicale de menu (accords et basse synthétiques, tempo entraînant). */
  startMusic(): void {
    const c = this.ctx;
    if (!c || !this.musicBus || this.musicTimer !== null) return;
    const chords = [
      [57, 60, 64],
      [53, 57, 60],
      [48, 52, 55],
      [55, 59, 62],
    ];
    const bpm = 112;
    const beat = 60 / bpm;
    let step = 0;
    let next = c.currentTime + 0.1;
    const midi = (n: number): number => 440 * Math.pow(2, (n - 69) / 12);
    const play = (freq: number, t: number, dur: number, type: OscillatorType, vol: number): void => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type;
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(this.musicBus!);
      o.start(t);
      o.stop(t + dur + 0.05);
    };
    const tick = (): void => {
      while (next < c.currentTime + 0.4) {
        const bar = Math.floor(step / 8) % chords.length;
        const ch = chords[bar]!;
        const pos = step % 8;
        if (pos % 2 === 0) play(midi(ch[0]! - 24), next, beat * 0.9, 'triangle', 0.22);
        if (pos === 0 || pos === 3 || pos === 6) ch.forEach((n) => play(midi(n), next, beat * 1.4, 'sawtooth', 0.035));
        if (pos % 2 === 1) play(midi(ch[(pos >> 1) % 3]! + 12), next, beat * 0.4, 'square', 0.025);
        next += beat / 2;
        step++;
      }
    };
    tick();
    this.musicTimer = window.setInterval(tick, 150);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) window.clearInterval(this.musicTimer);
    this.musicTimer = null;
  }
}
