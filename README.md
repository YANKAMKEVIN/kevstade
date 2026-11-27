# Ligue Éclair — football arcade

Football arcade **5 contre 5 en arène** (TypeScript + Canvas) avec un **mode carrière longue durée** : 32 clubs fictifs répartis en 4 divisions, montées et descentes, Coupe Nationale, Coupe des Étoiles continentale, mercato, centre de formation, installations, contrats, vieillissement des joueurs, 24 succès et objectifs du président saison après saison. Tous les clubs, joueurs et marques sont inventés.

**Jouer :** https://yankamkevin.github.io/kevstade/

## Commandes
| Action | Clavier | Manette | Tactile |
|---|---|---|---|
| Se déplacer | Z Q S D / W A S D / flèches | stick gauche | stick (moitié gauche) |
| Passe · changer de joueur en défense | J / Espace | A | PASSE |
| Tir (maintenir = plus fort) · tacle | K / Entrée | B / X | TIR |
| Lob | L | Y | LOB |
| Sprint | Maj | gâchettes / LB RB | SPRINT |
| Pause | Échap / P | Start | ❚❚ |

La jauge **Éclair** se remplit en jouant (passes réussies, tirs cadrés, arrêts). Pleine, le prochain tir devient une frappe Éclair quasi imparable.

## Carrière
- 22 rendez-vous par saison : 14 journées de championnat, 5 tours de coupe, 3 matchs de Coupe des Étoiles pour les meilleurs.
- Chaque match se joue en direct, en accéléré automatique ou se simule en un clic.
- Budget, salaires, sponsors, billetterie, stade, centre d’entraînement et académie qui sortent des jeunes chaque saison.
- 3 emplacements de sauvegarde, export et import.

## Architecture
```
src/core      aléatoire déterministe, vecteurs
src/match     moteur de match pur à pas fixe (60 Hz) : ballon, gardiens, IA, actions, tirs au but
src/career    monde, calendrier, classement, simulation rapide, finances, mercato, saison, succès
src/save      sauvegarde versionnée (v2) avec somme de contrôle, copie de secours et migrations
src/render    rendu Canvas : pelouse et tribunes pré-rendues, joueurs, ballon, effets, radar
src/input     clavier, manette, commandes tactiles
src/audio     sons et ambiance synthétisés (WebAudio)
src/ui        écrans de carrière, écussons SVG, styles
src/game      application et déroulé des matchs
```
- Le moteur de match est déterministe (graine stockée dans l’état) : le même match rejoué donne le même résultat.
- Perf mobile : décors pré-rendus, qualité automatique selon la fréquence d’images.

## Qualité
```
npm ci
npm run ci     # types + lint + tests + build + parcours navigateur
```
- **77 tests** Vitest, dont un parcours simulé de deux saisons complètes avec le vrai moteur de match.
- **Parcours navigateur** (`e2e/playthrough.mjs`, Playwright) : le bot crée une carrière, parcourt les onglets, recrute, joue des matchs en direct, simule le reste de la saison, vérifie la reprise après rechargement, puis teste le tactile sur iPhone en paysage.
- La CI GitHub bloque le déploiement Pages si une étape échoue.
