import { describe, expect, it } from 'vitest';
import { FrameStats } from '../src/game/frameStats';

describe('mesure du coût par image', () => {
  it('vide : tout à zéro', () => {
    expect(new FrameStats().summary()).toEqual({ frames: 0, mean: 0, p50: 0, p95: 0, max: 0 });
  });
  it('moyenne, médiane, 95e centile et maximum', () => {
    const f = new FrameStats();
    for (let i = 1; i <= 100; i++) f.record(i);
    const s = f.summary();
    expect(s.frames).toBe(100);
    expect(s.mean).toBeCloseTo(50.5);
    expect(s.p50).toBe(51);
    expect(s.p95).toBe(96);
    expect(s.max).toBe(100);
  });
  it('tampon circulaire : seules les dernières images comptent, le total continue', () => {
    const f = new FrameStats(10);
    for (let i = 0; i < 25; i++) f.record(i < 15 ? 1000 : 2);
    const s = f.summary();
    expect(s.frames).toBe(25);
    expect(s.max).toBe(2);
  });
  it('remise à zéro', () => {
    const f = new FrameStats(4);
    f.record(9);
    f.reset();
    f.record(3);
    expect(f.summary()).toMatchObject({ frames: 1, max: 3 });
  });
});
