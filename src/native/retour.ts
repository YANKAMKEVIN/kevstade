/** Ce que fait le bouton retour du téléphone. */
export type ActionRetour = 'quitter' | 'pause' | 'reprendre' | 'rien' | 'accueil' | 'menu' | 'hub' | 'bouton' | 'titre';

/** Ce que voit le joueur au moment d'appuyer sur retour. */
export interface EtatRetour {
  /** Écran affiché (body[data-screen]). */
  ecran: string;
  /** En match : pause affichée ; match terminé (le résultat arrive). */
  pause: boolean;
  fini: boolean;
  /** Onglet ouvert dans le bureau du club (hub). */
  onglet: string;
  /** L'écran a son propre bouton « Retour » (ou « Continuer », « Menu »…). */
  bouton: boolean;
}

/**
 * Bouton retour : en plein match, il met en pause puis reprend (jamais d'abandon accidentel) ;
 * dans le bureau du club, il revient à l'accueil puis au menu (carrière sauvegardée) ; avant le coup
 * d'envoi, il ramène au bureau ; ailleurs, il fait comme le bouton « Retour » de l'écran ; au titre,
 * il quitte l'appli.
 */
export function actionRetour(e: EtatRetour): ActionRetour {
  switch (e.ecran) {
    case 'title': return 'quitter';
    case 'match': return e.fini ? 'rien' : e.pause ? 'reprendre' : 'pause';
    case 'hub': return e.onglet === 'accueil' ? 'menu' : 'accueil';
    case 'intro': return 'hub';
    default: return e.bouton ? 'bouton' : 'titre';
  }
}

/** Boutons « retour » des écrans, du plus naturel au repli. */
export const BOUTONS_RETOUR = ['[data-act=options-back]', '[data-act=slots]', '[data-act=title]', '[data-act=to-hub]'] as const;
