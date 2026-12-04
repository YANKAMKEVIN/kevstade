/** Illustrations peintes (générées hors ligne puis converties en WebP). Absentes : dégradés de repli. */
const files = import.meta.glob('../assets/art/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

const byId: Record<string, string> = {};
for (const [path, url] of Object.entries(files)) {
  const id = path.split('/').pop()!.replace('.webp', '');
  byId[id] = url;
}

export const ART_IDS = Object.keys(byId);

export function artUrl(id: string): string | null {
  return byId[id] ?? null;
}

export function stadiumArt(division: number, stars: boolean): string {
  if (stars) return 'stade_etoiles';
  return `stade_d${Math.max(0, Math.min(3, division)) + 1}`;
}
