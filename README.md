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

## Appli Android

L'APK se télécharge depuis le téléphone : <https://github.com/yankamkevin/kevstade/releases/latest/download/kevstade.apk> (l'ouvrir, puis autoriser l'installation).

- Plein écran, écran toujours allumé, icône et écran de démarrage tirés de l'illustration du titre (la reprise de volée sous l'orage).
- Commandes tactiles : stick sous le pouce gauche, boutons Passe, Tir, Lob et Sprint à droite.
- Bouton retour :
  - en plein match, il met en pause, puis reprend (jamais d'abandon accidentel) ;
  - dans le bureau du club, il revient à l'accueil, puis au menu (carrière sauvegardée) ;
  - avant le coup d'envoi, il ramène au bureau ;
  - ailleurs, il fait comme le bouton « Retour » de l'écran ;
  - au titre, il quitte l'appli.
- Quand l'appli passe derrière, le match se met en pause, le son se coupe et la carrière est sauvegardée.
- Tout est embarqué, polices comprises : l'appli marche hors ligne.

La CI (`.github/workflows/android.yml`) construit l'APK, le fait jouer au doigt sur un émulateur Android (`e2e/android.mjs` : nouvelle carrière, bureau du club, vrai match au stick tactile, bouton retour, arrière-plan, paysage) puis le publie dans les Releases à chaque fusion. Signature : secrets `ANDROID_KEYSTORE_BASE64` et `ANDROID_KEYSTORE_PASSWORD`, créés par `bash mobile/creer-cle.sh`.

## Appli iOS

Le même jeu existe en appli iPhone et iPad (Capacitor), construite et lancée sur un simulateur iPhone à chaque PR (`.github/workflows/ios.yml`, `e2e/ios.mjs`).

- **Usages d'iOS** : plein écran sans barre d'état, indicateur d'accueil discret (un premier glisser du bas ne quitte pas la partie par mégarde), interface hors de l'encoche et de la barre d'accueil (`env(safe-area-inset-*)`), pas de rebond de la page. Le **glisser depuis le bord gauche** fait ce que fait le bouton retour d'Android ; l'appli ne se ferme jamais d'elle-même (règle de l'App Store). En arrière-plan, la partie se met en pause.
- **Icône et démarrage** : `npm run mobile:icones-ios` (même source que l'icône Android).
- **Version** : `npm run mobile:ios` reprend la version de `package.json` (et le numéro de build, comme le versionCode d'Android).

```bash
npm run mobile:ios      # jeu construit -> ios/ (Mac avec Xcode pour la suite)
open ios/App/App.xcodeproj
```

**Ce qu'il reste à faire de ton côté (Kevin)** : sans compte Apple Developer (99 $ par an), l'appli n'est pas signée ; elle tourne sur le simulateur mais ne s'installe ni sur un vrai iPhone, ni sur TestFlight, ni sur l'App Store. Avec le compte, il faudra créer l'identifiant `dev.kevin.kevstade` dans App Store Connect et ajouter aux secrets du dépôt le certificat de distribution et une clé d'API App Store Connect ; la CI pourra alors publier sur TestFlight.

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
- **268 tests** Vitest (21 fichiers) :
  - moteur de match : physique du ballon (gravité, frottements, rebonds, poteaux, filets), règles (buts, c.s.c., périodes, but en or, tirs au but), IA et gardiens, déterminisme ;
  - carrière : une saison entière simulée en headless avec vérification du monde après chaque rendez-vous, mercato, progression, calendrier, finances, succès, deux saisons jouées avec le vrai moteur ;
  - sauvegarde : version, migrations, somme de contrôle, copie de secours, JSON corrompu, stockage indisponible, réglages abîmés, résumés des emplacements en cache (tenus à jour après sauvegarde, effacement, import, restauration, autre onglet), incidents signalés au joueur (copie de secours restaurée, emplacement illisible) ;
  - empreinte de simulation : une saison entière jouée avec le vrai moteur (dont des matchs à la manette scriptée) doit donner exactement le même résultat, au bit près — garde-fou de toute optimisation du moteur ;
  - mercato IA : tests de propriété sur 3 saisons et 3 graines (bot qui achète, vend, libère) : effectifs entre 5 et 14, budgets jamais négatifs, chaque joueur dans un seul effectif ;
  - entrées : clavier, manette et tactile fusionnés.
- **Tests navigateur Playwright** (`e2e/specs`, `npm run e2e:specs`, 33 cas) : smoke (titre, sauvegarde corrompue, secours, stockage bloqué), traversée de tous les écrans, match en direct avec pause et pause automatique quand l’onglet est caché, téléphone en paysage (tactile, ratio de pixels plafonné à 2, cibles de 44 px, titre jamais coupé), titre sans relecture des emplacements et mis à jour par un autre onglet, bandeau des incidents de sauvegarde (accessible, fermé au clavier ou au doigt), clavier (focus visible, pause et reprise sans tir parasite).
- **Mesure de performance** (`perf.spec.ts`, `mobile-perf.spec.ts`) : un match IA contre IA à vitesse réelle ; coût de chaque image mesuré dans le jeu (`window.__kevstade.perf()`), images/s et octets alloués par image (tas V8). Sur ordinateur et sur iPhone 13 simulé avec processeur ralenti ×4, avec des seuils larges.
- **Captures de référence de l’interface** (`visual-ui.spec.ts`) : 15 écrans (titre, bandeau, aide, options, emplacements, nouvelle carrière, six onglets du hub, match amical, pause, résultat) avec carrière et horloge déterministes.
- **Captures de référence du rendu Canvas** (`e2e/specs/visual.spec.ts`) : quatre scènes de match figées (graine fixe, pas de temps fixe) servies par `scenes.html`, comparées à `e2e/specs/__screenshots__` avec une petite tolérance d’anticrénelage. Après un changement visuel voulu : `npm run e2e:visual:update`, puis relire les images.
- **Parcours du bot** (`e2e/playthrough.mjs`, `npm run e2e:bot`) : le bot crée une carrière, recrute, joue des matchs en direct, simule le reste de la saison, vérifie la reprise après rechargement, puis teste le tactile sur iPhone.
- Variables utiles en local : `PW_CHROMIUM` (Chromium déjà installé), `PW_PORT` et `E2E_PORT` (ports des serveurs de test).
- La CI GitHub bloque la fusion et le déploiement Pages si une étape échoue.

## Perf mobile
- Ratio de pixels plafonné (1 / 2 / 2,5 selon la qualité, 2 en automatique) et baisse automatique si la fréquence d’images chute.
- Onglet caché : match en pause, sauvegarde, contexte audio suspendu.
- Boucle de match sans allocation par image : particules compactées en place, tri en profondeur et traînée du ballon recyclés, HUD mis à jour seulement quand il change, couleurs ombrées mises en cache.
- Rendu : ~40 Ko alloués par image de match (58 Ko avant la passe 3 : buts, ciel, halos, joueurs dessinés sans objets temporaires) ; le reste vient surtout des nombres passés au canvas.
- Moteur et entrées quasi sans allocation : 26,9 Ko alloués par pas de simulation avant, 1,7 Ko après (et 11,3 µs → 2,9 µs par pas) ; mesure : `npm run bench:alloc`.
