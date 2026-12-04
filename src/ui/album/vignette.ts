import { fullName, overall } from '../../career/players';
import type { Player } from '../../career/types';
import { artUrl } from '../art';
import { esc } from '../dom';
import { POS_LABEL, rarete } from '../fmt';
import { portraitSvg, type Tenue } from './portrait';

/** Numéro de case de l'album, sur deux chiffres : « N° 07 ». */
export const numeroCase = (n: number): string => `N° ${String(n).padStart(2, '0')}`;

export interface Etiquette {
  texte: string;
  ton?: 'rouge' | 'blanc';
}

export interface VignetteOpts {
  /** Tenue du club (celle du gardien pour un gardien). */
  tenue: Tenue;
  /** Numéro de la case dans la page. */
  n: number;
  /** Attributs HTML du bouton (data-act, data-testid…) ; sans eux la vignette n'est pas cliquable. */
  attrs?: string;
  selected?: boolean;
  /** Petites étiquettes collées en travers (titulaire, blessé, à l'échange). */
  etiquettes?: Etiquette[];
  /** Ligne sous le nom (âge, prix…). */
  legende?: string;
}

/**
 * Vignette d'un joueur : image (portrait peint pour une star, buste dessiné sinon), poste, note,
 * cartouche du nom. Une star est une vignette « brillante » : le reflet passe dessus au repos.
 */
export function vignetteJoueur(p: Player, o: VignetteOpts): string {
  const note = overall(p);
  const peint = p.star ? artUrl(`star_${p.star}`) : null;
  const num = `<span class="vignette__num">${numeroCase(o.n)}</span>`;
  const image = peint ? `<span class="vignette__img vignette__img--peint" style="background-image:url('${peint}')">${num}</span>` : `<span class="vignette__img">${portraitSvg(p.look, o.tenue, p.number)}${num}</span>`;
  const tag = o.attrs ? 'button' : 'div';
  const cls = ['vignette', p.star ? 'vignette--brillante' : '', o.selected ? 'sel' : ''].filter(Boolean).join(' ');
  return `<${tag} class="${cls}" ${o.attrs ?? ''} aria-label="${esc(fullName(p))}, ${POS_LABEL[p.pos]}, note ${note}">
    ${image}
    <span class="pos ${p.pos}">${POS_LABEL[p.pos]}</span><span class="ovr ${rarete(note)}">${note}</span>
    ${(o.etiquettes ?? []).map((e) => `<span class="vignette__etiq ${e.ton ? `vignette__etiq--${e.ton}` : ''}">${esc(e.texte)}</span>`).join('')}
    <span class="vignette__nom">${esc(p.last)}</span>
    ${o.legende ? `<span class="vignette__leg">${o.legende}</span>` : ''}
  </${tag}>`;
}

/** Case vide de l'album : cadre en pointillés, numéro en filigrane, ce qu'il reste à y coller. */
export function caseVide(n: number, texte: string, attrs = ''): string {
  const tag = attrs ? 'button' : 'div';
  return `<${tag} class="case" ${attrs}><span class="case__num" aria-hidden="true">${String(n).padStart(2, '0')}</span><span class="case__txt">${esc(texte)}</span></${tag}>`;
}
