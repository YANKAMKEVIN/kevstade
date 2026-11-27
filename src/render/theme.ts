/** Ambiance visuelle de chaque stade (division) : herbe, ciel, foule, éclairage. */
export interface StadiumTheme {
  id: string;
  grassA: string;
  grassB: string;
  line: string;
  sky: [string, string];
  stand: string;
  crowdDensity: number;
  crowdColors: string[];
  lights: number;
  /** Teinte globale (multiplication légère) : lumière dorée, crépuscule, nuit. */
  tint: string;
  tintAlpha: number;
  boards: [string, string];
}

export const THEMES: StadiumTheme[] = [
  {
    id: 'd1',
    grassA: '#1f7a3c',
    grassB: '#248a44',
    line: 'rgba(255,255,255,0.92)',
    sky: ['#050816', '#14204a'],
    stand: '#0d1330',
    crowdDensity: 1,
    crowdColors: ['#ffd400', '#19d3c5', '#ff4b3e', '#f5efe0', '#7c3aed', '#1d4ed8'],
    lights: 1,
    tint: '#1a2a6c',
    tintAlpha: 0.1,
    boards: ['#0b1230', '#ffd400'],
  },
  {
    id: 'd2',
    grassA: '#22743a',
    grassB: '#2a8545',
    line: 'rgba(255,255,255,0.88)',
    sky: ['#0a1028', '#26305e'],
    stand: '#141a3a',
    crowdDensity: 0.8,
    crowdColors: ['#ffd400', '#19d3c5', '#f5efe0', '#ff4b3e'],
    lights: 0.85,
    tint: '#1f2b5c',
    tintAlpha: 0.12,
    boards: ['#101a40', '#19d3c5'],
  },
  {
    id: 'd3',
    grassA: '#2c7a35',
    grassB: '#348a3e',
    line: 'rgba(255,255,255,0.85)',
    sky: ['#2b1d4a', '#d9724a'],
    stand: '#2a2338',
    crowdDensity: 0.55,
    crowdColors: ['#f5efe0', '#ff4b3e', '#ffd400', '#60a5fa'],
    lights: 0.6,
    tint: '#ff7a3d',
    tintAlpha: 0.08,
    boards: ['#2a1f3a', '#ff4b3e'],
  },
  {
    id: 'd4',
    grassA: '#3d8a33',
    grassB: '#4a9a3c',
    line: 'rgba(255,253,240,0.8)',
    sky: ['#f6c35b', '#ffe2a3'],
    stand: '#5a4631',
    crowdDensity: 0.25,
    crowdColors: ['#f5efe0', '#ffd400', '#0b1230', '#ff4b3e'],
    lights: 0,
    tint: '#ffb347',
    tintAlpha: 0.1,
    boards: ['#3b2f22', '#ffd400'],
  },
  {
    id: 'etoiles',
    grassA: '#1a6f3a',
    grassB: '#1f7f43',
    line: 'rgba(255,255,255,0.95)',
    sky: ['#03030c', '#1b1240'],
    stand: '#0a0b22',
    crowdDensity: 1,
    crowdColors: ['#ffd400', '#ffe98a', '#f5efe0', '#19d3c5', '#a78bfa'],
    lights: 1,
    tint: '#3b2a8a',
    tintAlpha: 0.1,
    boards: ['#07081a', '#ffd400'],
  },
];

export function themeFor(division: number, stars: boolean): StadiumTheme {
  if (stars) return THEMES[4]!;
  return THEMES[Math.max(0, Math.min(3, division))]!;
}
