import { readFileSync, readdirSync } from 'node:fs';

const dir = new URL('../../src/ui/album/', import.meta.url);

/** Feuilles de style de l'identité « album de vignettes », par nom de fichier. */
export const ALBUM_CSS: Record<string, string> = Object.fromEntries(
  readdirSync(dir)
    .filter((f) => f.endsWith('.css'))
    .map((f) => [f, readFileSync(new URL(f, dir), 'utf8')]),
);

/** Toutes les feuilles, bout à bout. */
export const ALL_CSS = Object.values(ALBUM_CSS).join('\n');

/** Corps de la première règle dont le sélecteur est exactement `selector`. */
export function rule(selector: string, css = ALL_CSS): string {
  const re = new RegExp(`(^|[}\\s,])${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`, 'm');
  const m = re.exec(css);
  if (!m) throw new Error(`sélecteur introuvable : ${selector}`);
  return m[2]!;
}
