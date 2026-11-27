import type { Crest } from '../career/types';
import { esc } from './dom';

const SHAPES: Record<Crest['shape'], string> = {
  ecu: 'M50 4 L92 14 L92 52 C92 76 72 90 50 98 C28 90 8 76 8 52 L8 14 Z',
  rond: 'M50 4 A46 46 0 1 1 49.9 4 Z',
  losange: 'M50 2 L96 50 L50 98 L4 50 Z',
  hexa: 'M50 3 L91 26 L91 74 L50 97 L9 74 L9 26 Z',
};

const ICONS: Record<Crest['icon'], string> = {
  eclair: 'M56 18 L30 54 L47 54 L40 84 L70 44 L53 44 Z',
  etoile: 'M50 20 L58 42 L82 42 L63 56 L70 80 L50 66 L30 80 L37 56 L18 42 L42 42 Z',
  couronne: 'M24 66 L20 34 L36 48 L50 26 L64 48 L80 34 L76 66 Z M24 72 L76 72 L76 78 L24 78 Z',
  lion: 'M50 22 C66 22 76 34 76 48 C76 54 72 58 70 62 L74 76 L60 70 L50 78 L40 70 L26 76 L30 62 C28 58 24 54 24 48 C24 34 34 22 50 22 Z M40 46 A4 4 0 1 0 40.1 46 Z M60 46 A4 4 0 1 0 60.1 46 Z',
  vague: 'M16 58 C26 44 36 44 44 56 C52 68 62 68 70 54 C76 44 82 44 86 48 L86 62 C80 58 76 60 72 66 C62 80 48 80 40 66 C34 56 28 56 16 70 Z M22 40 C32 28 44 28 52 38 C44 34 34 36 22 48 Z',
  montagne: 'M14 76 L40 32 L52 50 L62 38 L86 76 Z M40 32 L46 42 L34 42 Z',
  tour: 'M34 78 L34 40 L28 40 L28 26 L36 26 L36 32 L44 32 L44 26 L56 26 L56 32 L64 32 L64 26 L72 26 L72 40 L66 40 L66 78 Z M46 78 L46 62 A4 4 0 0 1 54 62 L54 78 Z',
  aile: 'M18 62 C30 34 56 24 84 26 C74 32 70 36 66 42 C74 42 78 44 80 46 C70 50 62 52 56 56 C62 58 64 60 64 64 C50 64 34 66 18 62 Z',
  ancre: 'M47 20 A6 6 0 1 1 53 20 L53 30 L64 30 L64 36 L53 36 L53 72 C62 70 70 64 72 56 L66 56 L76 44 L82 58 L78 57 C74 72 62 82 50 82 C38 82 26 72 22 57 L18 58 L24 44 L34 56 L28 56 C30 64 38 70 47 72 L47 36 L36 36 L36 30 L47 30 Z',
  soleil: 'M50 34 A16 16 0 1 1 49.9 34 Z M48 14 L52 14 L52 26 L48 26 Z M48 74 L52 74 L52 86 L48 86 Z M14 48 L26 48 L26 52 L14 52 Z M74 48 L86 48 L86 52 L74 52 Z M24 22 L33 31 L30 34 L21 25 Z M67 66 L76 75 L73 78 L64 69 Z M76 25 L67 34 L64 31 L73 22 Z M33 69 L24 78 L21 75 L30 66 Z',
  fleche: 'M20 70 L56 34 L46 34 L46 24 L76 24 L76 54 L66 54 L66 44 L30 80 Z',
  chene: 'M50 18 C64 18 76 28 76 42 C76 54 66 62 54 62 L54 82 L46 82 L46 62 C34 62 24 54 24 42 C24 28 36 18 50 18 Z',
};

/** Écusson SVG d'un club (forme, icône, couleurs). */
export function crestSvg(c: Crest, size = 48, label = ''): string {
  const [bg, fg, rim] = c.colors;
  return `<svg class="crest" width="${size}" height="${size}" viewBox="0 0 100 100" role="img" aria-label="${esc(label || 'écusson')}">
    <path d="${SHAPES[c.shape]}" fill="${bg}" stroke="${rim}" stroke-width="5"/>
    <path d="${SHAPES[c.shape]}" fill="url(#crest-shine)" opacity="0.35"/>
    <path d="${ICONS[c.icon]}" fill="${fg}" stroke="rgba(0,0,0,0.25)" stroke-width="1.5"/>
  </svg>`;
}

/** Dégradé partagé (inséré une fois dans le document). */
export const CREST_DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <linearGradient id="crest-shine" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="0.5" stop-color="#fff" stop-opacity="0"/></linearGradient>
</defs></svg>`;
