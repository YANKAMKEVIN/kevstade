import { describe, expect, it } from 'vitest';
import { Fx, compact, type TrailPoint } from '../src/render/fx';
import { parseColor, shade } from '../src/render/pitch';
import { pushTrail } from '../src/render/renderer';

describe('rendu : couleurs', () => {
  it('parseColor lit #rrggbb, #rgb et rgb()', () => {
    expect(parseColor('#ff8000')).toEqual([255, 128, 0]);
    expect(parseColor('#f80')).toEqual([255, 136, 0]);
    expect(parseColor('rgb(1, 2, 3)')).toEqual([1, 2, 3]);
    expect(parseColor('rgba(10,20,30,0.5)')).toEqual([10, 20, 30]);
    expect(parseColor('pas une couleur')).toBeNull();
  });

  it('shade accepte une couleur déjà assombrie (gardien : plus de « rgb(NaN,…) »)', () => {
    const once = shade('#19d3c5', -0.45);
    const twice = shade(once, -0.25);
    expect(twice).not.toMatch(/NaN/);
    expect(twice).toMatch(/^rgb\(\d+,\d+,\d+\)$/);
  });

  it('shade reste dans 0–255 et renvoie la même chaîne (cache) pour les mêmes entrées', () => {
    expect(shade('#ffffff', 0.9)).toBe('rgb(255,255,255)');
    expect(shade('#000000', -0.9)).toBe('rgb(0,0,0)');
    expect(shade('#123456', 0.2)).toBe(shade('#123456', 0.2));
    expect(shade('???', 0.1)).toMatch(/^rgb\(/);
  });
});

describe('rendu : effets sans allocation par image', () => {
  it('compact retire en place sans changer de tableau', () => {
    const a = [1, 2, 3, 4, 5, 6];
    const ref = a;
    compact(a, (x) => x % 2 === 0);
    expect(a).toBe(ref);
    expect(a).toEqual([2, 4, 6]);
    compact(a, () => false);
    expect(a).toEqual([]);
  });

  it('Fx.update garde le même tableau de particules et retire les mortes', () => {
    const fx = new Fx();
    const parts = fx.parts;
    fx.burst(0, 0, 20, '#fff');
    fx.update(0.016);
    expect(fx.parts).toBe(parts);
    expect(fx.parts.length).toBe(20);
    for (let i = 0; i < 120; i++) fx.update(0.016);
    expect(fx.parts.length).toBe(0);
    expect(fx.parts).toBe(parts);
  });

  it('le nombre de particules est plafonné (mobile)', () => {
    const fx = new Fx();
    for (let i = 0; i < 10; i++) fx.confetti(0, ['#f00', '#0f0']);
    expect(fx.parts.length).toBeLessThanOrEqual(fx.max);
  });

  it('les particules ne passent jamais sous le sol et le flash s’éteint', () => {
    const fx = new Fx();
    fx.burst(0, 0, 30, '#fff', 10, 'spark');
    fx.flash = 1;
    for (let i = 0; i < 30; i++) {
      fx.update(0.016);
      for (const p of fx.parts) expect(p.z).toBeGreaterThanOrEqual(0);
    }
    expect(fx.flash).toBeLessThan(1);
    for (let i = 0; i < 60; i++) fx.update(0.016);
    expect(fx.flash).toBe(0);
  });

  it('les éclairs expirent', () => {
    const fx = new Fx();
    fx.bolts.push({ x: 0, y: 0, life: 0.1, seed: 1 });
    const bolts = fx.bolts;
    for (let i = 0; i < 10; i++) fx.update(0.016);
    expect(fx.bolts).toBe(bolts);
    expect(fx.bolts).toHaveLength(0);
  });

  it('pushTrail recycle les points : longueur bornée, plus d’allocation une fois pleine', () => {
    const trail: TrailPoint[] = [];
    for (let i = 0; i < 7; i++) pushTrail(trail, 7, i, 0, 0, false);
    const pool = new Set(trail);
    for (let i = 7; i < 50; i++) pushTrail(trail, 7, i, 0, 0, false);
    expect(trail).toHaveLength(7);
    for (const p of trail) expect(pool.has(p)).toBe(true);
    expect(trail.map((p) => p.x)).toEqual([43, 44, 45, 46, 47, 48, 49]);
  });

  it('pushTrail raccourcit la traînée quand la longueur maximale baisse et la vide à 0', () => {
    const trail: TrailPoint[] = [];
    for (let i = 0; i < 14; i++) pushTrail(trail, 14, i, 0, 0, true);
    pushTrail(trail, 7, 99, 0, 0, false);
    expect(trail).toHaveLength(7);
    expect(trail.at(-1)!.x).toBe(99);
    pushTrail(trail, 0, 0, 0, 0, false);
    expect(trail).toHaveLength(0);
  });
});
