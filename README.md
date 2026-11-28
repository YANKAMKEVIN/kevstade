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
npm run ci     # types + lint + tests + build + tests navigateur + parcours du bot
```
- **256 tests** Vitest (19 fichiers) :
  - moteur de match : physique du ballon (gravité, frottements, rebonds, poteaux, filets), règles (buts, c.s.c., périodes, but en or, tirs au but), IA et gardiens, déterminisme ;
  - carrière : une saison entière simulée en headless avec vérification du monde après chaque rendez-vous, mercato, progression, calendrier, finances, succès, deux saisons jouées avec le vrai moteur ;
  - sauvegarde : version, migrations, somme de contrôle, copie de secours, JSON corrompu, stockage indisponible, réglages abîmés, résumés des emplacements en cache (tenus à jour après sauvegarde, effacement, import, restauration, autre onglet) ;
  - empreinte de simulation : une saison entière jouée avec le vrai moteur (dont des matchs à la manette scriptée) doit donner exactement le même résultat, au bit près — garde-fou de toute optimisation du moteur ;
  - mercato IA : tests de propriété sur 3 saisons et 3 graines (bot qui achète, vend, libère) : effectifs entre 5 et 14, budgets jamais négatifs, chaque joueur dans un seul effectif ;
  - entrées : clavier, manette et tactile fusionnés.
- **Tests navigateur Playwright** (`e2e/specs`, `npm run e2e:specs`, 18 cas) : smoke (titre, sauvegarde corrompue, secours, stockage bloqué), traversée de tous les écrans, match en direct avec pause et pause automatique quand l’onglet est caché, téléphone en paysage (tactile, ratio de pixels plafonné à 2), titre sans relecture des emplacements et mis à jour par un autre onglet.
- **Captures de référence du rendu Canvas** (`e2e/specs/visual.spec.ts`) : quatre scènes de match figées (graine fixe, pas de temps fixe) servies par `scenes.html`, comparées à `e2e/specs/__screenshots__` avec une petite tolérance d’anticrénelage. Après un changement visuel voulu : `npm run e2e:visual:update`, puis relire les images.
- **Parcours du bot** (`e2e/playthrough.mjs`, `npm run e2e:bot`) : le bot crée une carrière, recrute, joue des matchs en direct, simule le reste de la saison, vérifie la reprise après rechargement, puis teste le tactile sur iPhone.
- Variables utiles en local : `PW_CHROMIUM` (Chromium déjà installé), `PW_PORT` et `E2E_PORT` (ports des serveurs de test).
- La CI GitHub bloque la fusion et le déploiement Pages si une étape échoue.

## Perf mobile
- Ratio de pixels plafonné (1 / 2 / 2,5 selon la qualité, 2 en automatique) et baisse automatique si la fréquence d’images chute.
- Onglet caché : match en pause, sauvegarde, contexte audio suspendu.
- Boucle de match sans allocation par image : particules compactées en place, tri en profondeur et traînée du ballon recyclés, HUD mis à jour seulement quand il change, couleurs ombrées mises en cache.
- Moteur et entrées quasi sans allocation : 26,9 Ko alloués par pas de simulation avant, 1,7 Ko après (et 11,3 µs → 2,9 µs par pas) ; mesure : `npm run bench:alloc`.
