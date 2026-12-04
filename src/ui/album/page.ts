import { artUrl } from '../art';
import { esc } from '../dom';

/** Style inline d'une photo collée : l'illustration peinte, ou une trame de repli si elle manque. */
export function photoStyle(id: string): string {
  const url = artUrl(id);
  return url ? `background-image:url('${url}')` : 'background-image:radial-gradient(circle at 70% 30%, #2f5fb3, #0f2b5b 70%)';
}

/**
 * En-tête d'une page d'album : bouton de retour, photo panoramique collée de travers et titre de
 * la page posé dessus. `retour` porte les attributs du bouton (data-act, data-testid).
 */
export function enTete(o: { art: string; titre: string; sous?: string; retour: string; action?: string }): string {
  return `<header class="entete">
    <div class="entete__barre"><button class="btn btn--blanc btn--small" ${o.retour}>← RETOUR</button>${o.action ? `<div class="spacer"></div>${o.action}` : ''}</div>
    <div class="photo entete__photo" style="${photoStyle(o.art)}"><h1 class="h1 entete__titre">${esc(o.titre)}</h1></div>
    ${o.sous ? `<p class="entete__sous">${esc(o.sous)}</p>` : ''}
  </header>`;
}

/** Bandeau d'un chapitre du classeur de carrière : photo de la page, titre et numéro de page. */
export function chapitre(art: string, titre: string, page: number): string {
  return `<div class="col-12 photo chapitre" style="${photoStyle(art)}"><h2 class="h1 chapitre__titre">${esc(titre)}</h2><span class="chapitre__page">PAGE ${page}</span></div>`;
}
