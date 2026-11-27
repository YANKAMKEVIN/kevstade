import { describe, expect, it } from 'vitest';
import { createRng, hashString, poisson, shuffled } from '../src/core/rng';
import { angleDiff, clamp, dist, distToSegment, lerp, norm } from '../src/core/vec';

describe('rng', () => {
  it('est déterministe pour une même graine', () => {
    const a = createRng(42);
    const b = createRng(42);
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
  });
  it('donne des suites différentes pour des graines différentes', () => {
    expect(createRng(1).next()).not.toBe(createRng(2).next());
  });
  it('reste dans les bornes', () => {
    const r = createRng(7);
    for (let i = 0; i < 2000; i++) {
      const v = r.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      const n = r.int(3, 9);
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(9);
    }
  });
  it('reprend exactement depuis un état sauvegardé', () => {
    const r = createRng(99);
    r.next();
    const saved = r.state();
    const x = r.next();
    expect(createRng(saved).next()).toBe(x);
  });
  it('pick refuse une liste vide', () => {
    expect(() => createRng(1).pick([])).toThrow();
  });
  it('shuffled garde tous les éléments', () => {
    const a = [1, 2, 3, 4, 5, 6, 7, 8];
    const s = shuffled(a, createRng(3));
    expect(s.slice().sort()).toEqual(a);
    expect(a).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
  it('poisson a la bonne moyenne', () => {
    const r = createRng(5);
    let t = 0;
    for (let i = 0; i < 5000; i++) t += poisson(2.3, r);
    expect(t / 5000).toBeGreaterThan(2.1);
    expect(t / 5000).toBeLessThan(2.5);
  });
  it('hashString est stable', () => {
    expect(hashString('éclair')).toBe(hashString('éclair'));
    expect(hashString('a')).not.toBe(hashString('b'));
  });
});

describe('vec', () => {
  it('fonctions de base', () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-1, 0, 3)).toBe(0);
    expect(lerp(0, 10, 0.25)).toBe(2.5);
    expect(dist({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
    const n = norm(3, 4);
    expect(Math.hypot(n.x, n.y)).toBeCloseTo(1);
    expect(norm(0, 0)).toEqual({ x: 0, y: 0 });
  });
  it('angleDiff prend le chemin le plus court', () => {
    expect(angleDiff(0.1, -0.1)).toBeCloseTo(-0.2);
    expect(Math.abs(angleDiff(3.1, -3.1))).toBeLessThan(0.1);
  });
  it('distToSegment', () => {
    expect(distToSegment({ x: 5, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBeCloseTo(3);
    expect(distToSegment({ x: -4, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBeCloseTo(5);
  });
});
