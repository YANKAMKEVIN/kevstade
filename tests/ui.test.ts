import { describe, expect, it } from 'vitest';
import { NATIONAL_CLUBS, CONTINENTAL_CLUBS } from '../src/career/names';
import { stadiumArt } from '../src/ui/art';
import { photoStyle } from '../src/ui/album/page';
import { crestSvg } from '../src/ui/crest';
import { esc, fmtTime, ordinal } from '../src/ui/dom';
import { ovrBadge, potentialStars } from '../src/ui/fmt';
import { THEMES, themeFor } from '../src/render/theme';
import { shade } from '../src/render/pitch';
import { contrast } from '../src/render/sprites';
import { HALF_SECONDS } from '../src/game/matchRunner';

describe('interface', () => {
  it('échappe le HTML', () => {
    expect(esc('<b>"x" & \'y\'</b>')).toBe('&lt;b&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/b&gt;');
  });
  it('formats', () => {
    expect(ordinal(1)).toBe('1er');
    expect(ordinal(3)).toBe('3e');
    expect(fmtTime(3700)).toBe('1 h 01');
    expect(fmtTime(300)).toBe('5 min');
    expect(ovrBadge(85)).toContain('o5');
    expect(ovrBadge(42)).toContain('o1');
  });
  it('étoiles de potentiel entre 1 et 5', () => {
    const p = { potential: 99 } as Parameters<typeof potentialStars>[0];
    expect(potentialStars(p).match(/★/g)).toHaveLength(5);
  });
  it('chaque club a un écusson SVG valide et un nom unique', () => {
    const all = [...NATIONAL_CLUBS, ...CONTINENTAL_CLUBS];
    expect(new Set(all.map((c) => c.name)).size).toBe(40);
    expect(new Set(all.map((c) => c.short)).size).toBe(40);
    for (const c of all) {
      const svg = crestSvg(c.crest, 40, c.name);
      expect(svg).toContain('<svg');
      expect(svg).toContain(c.crest.colors[0]);
    }
  });
  it('illustrations : fond de repli quand l\'image manque', () => {
    expect(photoStyle('inexistante')).toContain('radial-gradient');
    expect(stadiumArt(3, false)).toBe('stade_d4');
    expect(stadiumArt(0, true)).toBe('stade_etoiles');
  });
  it('thèmes de stade par division', () => {
    expect(THEMES).toHaveLength(5);
    expect(themeFor(0, false).id).toBe('d1');
    expect(themeFor(3, false).id).toBe('d4');
    expect(themeFor(2, true).id).toBe('etoiles');
  });
  it('couleurs', () => {
    expect(shade('#808080', 0.5)).toBe('rgb(192,192,192)');
    expect(shade('#808080', -0.5)).toBe('rgb(64,64,64)');
    expect(contrast('#ffd400')).toBe('#0b1230');
    expect(contrast('#0b1230')).toBe('#f5efe0');
  });
  it('durées de match croissantes', () => {
    expect(HALF_SECONDS.court).toBeLessThan(HALF_SECONDS.normal);
    expect(HALF_SECONDS.normal).toBeLessThan(HALF_SECONDS.long);
  });
});
