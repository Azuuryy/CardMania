# CardMania

Prototype multijoueur de jeux de cartes dans le navigateur. Un salon contient une table, une discussion et les paramètres choisis par son hôte.

## Lancer le jeu

Avec Node.js 22 ou plus récent, depuis la racine du dépôt, exécuter les commandes suivantes.

```sh
npm ci
npm start
```

Ouvrir [CardMania en local](http://127.0.0.1:3000). Cliquer sur **Créer un salon**, inviter les autres joueurs puis utiliser **Choisir un jeu**. L’hôte peut changer de jeu dans le salon sans perdre les invités ni les messages. Le catalogue permet aussi de commencer avec un jeu déjà sélectionné. Le code de six caractères permet aussi de rejoindre le salon. Une fois la partie lancée, les nouvelles inscriptions sont fermées.

## Choisir une table

**Club** est le style initial. Depuis l’accueil, le salon ou la partie, ouvre **Paramètres → Style de table**, choisis un aperçu et clique sur **Appliquer**. Les autres joueurs gardent leur style. La préférence est enregistrée dans le navigateur. Les cartes sélectionnées et la partie restent en place.

**Essayer une table** lance une démo à quatre avec trois robots. **Réinitialiser** rétablit la donne de départ. La table occupe toute la fenêtre. Le bouton de discussion ouvre l’activité et les messages, avec une pastille pour les non lus. Les flèches tournent dans le sens du jeu et l’avatar éclairé indique qui joue. Chaque éventail adverse affiche jusqu’à neuf dos. Le compteur donne toujours le nombre réel de cartes. La pioche est cliquable.

| Table  | Présentation                        | Lien sur le port par défaut                  |
| ------ | ----------------------------------- | -------------------------------------------- |
| Club   | Tapis vert, bord orange, dos rouges | [Club](http://127.0.0.1:3000/?proto=club)    |
| Noyer  | Tapis cuivré, bord de bois          | [Noyer](http://127.0.0.1:3000/?proto=walnut) |
| Braise | Tapis orange, fond bordeaux         | [Braise](http://127.0.0.1:3000/?proto=ember) |
| Pop    | Tapis violet, bord rose             | [Pop](http://127.0.0.1:3000/?proto=pop)      |
| Orbite | Tapis bleu, bord vert d’eau         | [Orbite](http://127.0.0.1:3000/?proto=orbit) |

Les boutons **Valeur** et **Famille** (ou **Couleur**) trient la main localement. Un second clic sur le même bouton rétablit l’ordre initial. La préférence reste active entre les parties.

Le bouton **Plein écran** près des paramètres masque aussi l’en-tête. Utiliser **Échap** ou le bouton en haut à droite pour le retrouver.

Glisser une carte dans la main pour la déplacer, y compris pendant le tour des autres. Au clavier, utiliser Alt + flèche gauche ou droite sur une carte active. L’ordre manuel reste local à la manche. Déposer sur la table pour jouer la carte ou sa sélection. Au Kems et au Speed, viser une carte du centre. Le clic et les commandes restent disponibles. Sur téléphone, faire glisser le doigt le long de la main pour parcourir les cartes, puis tirer vers le haut pour en prendre une. Échap annule un déplacement.

**Paramètres → Animations** propose Système, Complètes ou Réduites. Système suit la préférence de l’appareil. Si celle-ci réduit les mouvements, un message unique propose de les activer dans le jeu seulement.

### Jouer en équipes

Les formats font partie des règles. Dans **Règles → Autour de la table**, cocher ceux que le jeu autorise. Dans le salon, l’hôte choisit l’un d’eux sous le nom du jeu. Chaque place doit être occupée avant le lancement. Cliquer sur une place libre permet de s’y asseoir ou d’y ajouter un robot. L’hôte peut aussi cliquer sur un joueur pour le déplacer, l’échanger ou le retirer, ou mélanger les groupes. Les places restent fixes jusqu’au retour au salon.

**Voir les cartes de ses coéquipiers**, au même endroit, affiche leurs mains en lecture seule sous la tienne. Cette règle est désactivée par défaut. Les paquets à l’aveugle restent cachés. Une victoire directe ou la première place donne la victoire à l’équipe du gagnant. Le décompte des points additionne les scores des membres. Les mises et les jetons restent individuels.

Pour créer une carte, ouvrir **Créer un jeu → Tilt ! → Cartes → Carte action**. Donner un nom comme « Feu », sélectionner **Faire piocher au suivant**, indiquer 3 et choisir une icône. **Ajouter au jeu** crée la règle modifiable. L’action possède son propre identifiant et peut être renommée sans casser la règle. Elle se décline par couleur ou se joue en joker. Dans un jeu classique, elle peut aussi être liée à une carte existante, comme le huit du 8 américain. **Cartes → Palette** permet de personnaliser les teintes et leurs noms. Enregistrer pour retrouver la variante dans **Mes jeux** sur ce navigateur. Les pictogrammes proviennent de [Lucide](https://lucide.dev/) et sont servis localement avec leur [licence](/icons-license).

L’atelier montre les règles comme une carte : ce qui permet de poser, ce qui se passe à chaque moment, puis la fin et les points. Les jeux à phases montrent leurs coups et les liens entre les phases. Cliquer sur un élément l’ouvre dans le panneau de droite. **Jouer avec** envoie le jeu au salon sans l’enregistrer.

### Garder et partager un jeu

**Enregistrer** ajoute le jeu à **Mes jeux**, dans ce navigateur. Le modèle CardMania reste intact. Le menu **•••** exporte un fichier, copie le jeu en texte, importe un jeu ou revient au modèle. **Mes jeux → Importer** accepte le fichier ou le texte reçu. Un fichier abîmé ou créé par une version plus récente est refusé sans toucher aux jeux enregistrés. Il n’y a ni compte ni synchronisation : exporter les jeux à conserver avant d’effacer les données du navigateur.

## Modèles

| Jeu            | Joueurs | Paramètres et règles                                                                                                                        |
| -------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Président      | 2 à 8   | Groupes de même taille, surenchère, passes, relance et classement. Rejouer après la fin applique les échanges automatiques selon les rangs. |
| Tarot          | 3 à 5   | 78 cartes, quatre enchères, appel à cinq, chien, écart, obligations de couleur et d’atout, plis et seuils du contrat.                       |
| Tilt !         | 2 à 8   | Défausse par valeur ou couleur, joker, pioche, recyclage, inversion, saut de tour et Écho pour rejouer.                                     |
| Table libre    | 1 à 8   | Pioche, pose, ramassage, tours facultatifs et pot à l’amiable.                                                                              |
| Belote         | 4       | Deux équipes, choix direct de l’atout, obligations, points et dix de der. Une donne sans annonces.                                          |
| Bataille       | 2 à 6   | Retournement des paquets, égalités et limite de 100 plis réglable.                                                                          |
| Pouilleux      | 2 à 8   | Paires automatiques, tirage aléatoire chez le voisin et un valet solitaire.                                                                 |
| 8 américain    | 2 à 6   | Défausse, huit pour choisir une famille, as et valet actifs.                                                                                |
| Rami           | 2 à 5   | Groupes, suites avec as haut, compléments et défausse. Sans seuil d’ouverture.                                                              |
| Canasta        | 2 à 4   | Variante individuelle à deux paquets, groupes naturels de sept, sans jokers ni barème officiel.                                             |
| Poker fermé    | 2 à 5   | Cinq cartes, un échange de trois cartes maximum, deux tours à mise fixe sans relance, comparaison et partage du pot.                        |
| Blackjack      | 1 à 6   | Banque automatique, mise de dix jetons, as flexible, sans double, séparation ni assurance.                                                  |
| Menteur        | 2 à 6   | Une pose cachée, famille imposée, contestation et ramassage.                                                                                |
| Kems           | 4       | Échanges simultanés, renouvellement au vote et annonces par équipes. Convenez du signal en privé, hors du salon.                            |
| Speed          | 2       | Deux piles, réserves privées, jeu simultané et déblocage.                                                                                   |
| Poule mouillée | 2 à 8   | Variante stop ou encore. Une famille en double fait perdre la série.                                                                        |

**Essayer avec des robots** sur la fiche du jeu lance une partie locale. Le Kems, le Speed et la Table libre se jouent sans robots.

## Composer le déroulement

**Créer un jeu → Nouveau jeu → Phases de jeu** permet de partir de zéro. Les modèles du catalogue sont des données. Au même endroit, on peut aussi copier le déroulement d’un modèle sans changer le paquet ou les réglages. Vérifier la distribution, les jetons et le seuil après cette copie.

- Sans phase personnalisée, **Partie** fournit les commandes de base. Dans chaque phase, on peut les garder ou les remplacer par ses propres coups.
- **Préparation** agit sur la table après la distribution. Les phases se suivent dans l’ordre choisi quand une action « Passer à la phase suivante » est exécutée. « Aller à la phase » vise une destination précise.
- Un coup définit son nom, quand il est possible et le moment dont il déclenche les règles. Chaque étape a sa propre condition. Pour avancer le tour, ajouter « Passer au joueur suivant ».
- La bibliothèque propose des actions de transfert, le suivi de ceux qui doivent encore jouer, des votes, des jetons et des comparaisons. Les opérations qui déplacent une sélection sont réservées aux coups. Les autres sont aussi disponibles dans les règles conditionnelles. Les comparaisons de cinq cartes, la valeur des plis et les procédures de contrat restent des opérations du moteur.
- Une erreur pendant une séquence annule le coup entier. Un jeu peut toutefois avoir des phases sans issue. Tester une partie avant d’inviter le groupe.

**Exemple** · Pour jouer au poker fermé sans échange, ouvrir le modèle, cliquer sur la phase **Échange**, la supprimer et tester. Les deux tours de mise s’enchaînent. Les consignes sont du texte libre à adapter.

Ce sont des variantes de démonstration. Le tarot s’appuie sur le [règlement de la Fédération française de tarot](https://www.fftarot.fr/assets/documents/ReglementFFT_DonnesLibres.pdf) pour les valeurs et les obligations de jeu. Le résultat indique le contrat et son écart. La répartition entre partenaires, les arrondis officiels, les primes, les cas particuliers de chelem, la restriction d’entame après appel et les donnes à annuler ne sont pas automatisés. Les robots utilisent des choix simples. Les jetons sont fictifs.

## Construire une règle

1. Dans **Créer un jeu**, choisir un modèle ou **Nouveau jeu** pour partir sans règle.
2. Dans **Cartes**, définir les valeurs par ordre de force, les familles et les copies. Ajouter éventuellement une famille spéciale (atout, excuse ou joker).
3. Dans **Partie**, régler les mains, les réserves, les jetons et la gestion du tour. **Contrats** associe des points et des rôles aux cartes.
4. Dans **Règles**, cliquer sur **+** dans la zone voulue, ou sur **Autre moment**. Combiner les conditions avec **Toutes** ou **Au moins une**. Cliquer sur **Si** pour inverser une condition.
5. Sélectionner **Tester**, puis **Atelier** pour retrouver le brouillon. **Enregistrer** l’ajoute à **Mes jeux** dans le navigateur. Les règles peuvent aussi être modifiées dans le salon avant la distribution.

Dans Tilt !, choisir la carte action « Pioche double » et modifier son effet. Elle peut par exemple faire piocher trois cartes au suivant puis sauter son tour si le jeu tourne dans le sens horaire. Ajouter ces deux actions à la même règle. La vue de jeu indique les règles déclenchées.

Toutes les règles de **Je peux poser si** doivent être satisfaites. Les règles **universelles** évaluent leurs conditions sur le même état avant les effets ordonnés. L’éditeur et le serveur bloquent les conflits détectés, par exemple passer et rejouer sur le même événement. Le contrôle est prudent et peut refuser des conditions complexes qu’il ne sait pas distinguer.

Les numéros donnent l’ordre des règles. **Avancer** et **Reculer** le changent. **Plus d’options** permet de nommer une règle, de la désactiver ou de choisir son ordre d’exécution. Une règle **ordonnée** laisse continuer les suivantes, qui voient ses effets. Une règle **prioritaire** interrompt la suite si elle se déclenche. Quand une valeur, une couleur ou une carte action disparaît, ses règles sont désactivées. Rétablir la valeur ou choisir une autre cible les réactive, sauf si elles étaient déjà désactivées manuellement.

Une victoire ou un décompte final arrête la résolution. Un effet de pioche automatique ne redéclenche pas la règle de pioche. Les consignes libres sont informatives.

Le moteur contrôle la structure et les limites de chaque configuration. Des règles contradictoires peuvent tout de même bloquer une partie. Les robots ne cherchent pas toutes les combinaisons possibles. Ils sont proposés pour les jeux au tour par tour sans collecte manuelle.

## Image Docker

Depuis le dépôt, lancer `docker compose up --build -d` pour essayer l’image en local sur [le port 3202](http://127.0.0.1:3202). Le fichier Compose laisse ce port accessible uniquement depuis le PC. L’image seule écoute sur `0.0.0.0:3000`. Lancer une instance unique, les salons vivent en mémoire.

## Déploiement continu

[GitHub Actions](https://github.com/Azuuryy/CardMania/actions/workflows/cardmania.yml) teste les pull requests et les pushs sur `main` avec Node 22 et Chrome. Pour la tête de `main`, le workflow construit une image Linux amd64, la lance et vérifie les ressources et la création d’un salon WebSocket. Il publie ensuite sur GHCR avec le jeton temporaire de GitHub Actions.

- `ghcr.io/azuuryy/cardmania:main` suit la dernière publication réussie.
- `ghcr.io/azuuryy/cardmania:sha-<SHA complet>` identifie une révision pour revenir en arrière. Pour figer exactement une image, utiliser son digest.

### Première installation sur Coolify

1. Si le [package](https://github.com/users/Azuuryy/packages/container/package/cardmania) est privé, [connecter le serveur au registre](https://coolify.io/docs/applications/builds/docker-registries) `ghcr.io` avec un compte qui peut lire le package et un [jeton GitHub classique](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry) limité à `read:packages`.
2. Créer une application [Docker Image](https://coolify.io/docs/applications/deployments/docker-image) sur le serveur cible. Choisir `ghcr.io/azuuryy/cardmania`, tag `main`, port interne `3000`, une instance et aucun port publié sur l’hôte. L’image définit déjà `HOST`, `PORT` et le contrôle de santé `/healthz`.
3. Définir le domaine HTTPS de l’application. Si la route wildcard du tunnel pointe déjà vers le proxy Coolify en HTTP, désactiver la redirection HTTP vers HTTPS de la ressource pour éviter une boucle. Consulter le [guide du tunnel avec proxy](https://coolify.io/docs/integrations/networking/cloudflare/tunnels/all-resource) pour les autres configurations.
4. Cliquer sur **Deploy**. Vérifier `/healthz` et ouvrir une invitation dans une deuxième fenêtre. Les connexions WebSocket utilisent `/ws` sur ce même domaine.

### Activer le déploiement après publication

Dans [Settings → Secrets and variables → Actions](https://github.com/Azuuryy/CardMania/settings/secrets/actions), ajouter deux secrets du dépôt.

| Secret            | Valeur                                                                                |
| ----------------- | ------------------------------------------------------------------------------------- |
| `COOLIFY_WEBHOOK` | URL HTTPS du **Deploy Webhook** de l’application Coolify, avec son UUID.              |
| `COOLIFY_TOKEN`   | Jeton de l’API Coolify autorisé à déployer cette application, sans le préfixe Bearer. |

Le [point d’entrée de déploiement](https://coolify.io/docs/api/endpoints/deployments/deploy-by-tag-or-uuid) doit être accessible en HTTPS depuis GitHub Actions. Aucun webhook Git supplémentaire à créer. Le workflow vérifie ensuite que `https://cardmania.ritsu-dev.eu/healthz` renvoie le SHA du commit. Pour utiliser un autre domaine, définir la variable de dépôt `CARDMANIA_URL` avec l’URL HTTPS de base.

Sans les deux secrets, seule l’image est publiée. Un seul secret présent provoque une erreur explicite. Après configuration, utiliser **Actions → CardMania → Run workflow → main** pour tester sans nouveau commit. Un redéploiement réinitialise les salons en mémoire.

## Exploitation

- Le serveur Node.js expose le site et le WebSocket `/ws` sur la même origine. Il valide les coups et transmet à chaque joueur l’état public, sa propre main et, si la règle est activée, celles de ses coéquipiers.
- Par défaut, `HOST=127.0.0.1` et `PORT=3000`. L’adresse de boucle locale fonctionne uniquement sur la même machine. Pour une instance distante, prévoir un domaine HTTPS et un proxy qui transmet le nom d’hôte et les connexions WebSocket à ce processus. Adapter `HOST` à l’interface interne de l’hébergement.
- Les salons sont en mémoire dans un processus unique. Un redémarrage les efface. Une déconnexion conserve la place pendant 60 secondes après détection. Quitter ou dépasser ce délai renvoie les participants au salon.
- Prototype pour parties entre proches. Avant ouverture publique, prévoir des limites par adresse, de la modération, une stratégie de persistance et des tests de charge.

## Validation

```sh
npm test
npm run test:e2e
```

Le second test démarre un serveur temporaire et utilise Chrome installé localement via Playwright. La variable `BROWSER_CHANNEL` permet de choisir un autre canal installé. Les captures restent dans `.test-output/`.

Le serveur et les essais locaux partagent `public/engine.js` et `public/rules.js`. Les modèles dans `public/games.js` sont des configurations sérialisables. Le serveur valide les paramètres dans `game.js` et transmet les états privés dans `server.js`. L’atelier est dans `public/studio.js` (panneau et onglets), `public/workshop.js` (phases et coups), `public/mapview.js` (carte) et `public/rulemap.js` (lecture des règles en phrases). Le fichier d’échange est décrit dans `public/gamefile.js`, la partie locale et le texte des règles dans `public/table.js` et les parcours dans `public/app.js`.

La table est dans `public/scene/` : `layout.js` calcule les positions, `motion.js` anime les cartes, `faces.js` les dessine, `center.js` traduit l’état du jeu en affichage, `input.js` gère la souris, le doigt et le clavier, `lobby.js` place les joueurs du salon autour de la même table, `scene.js` relie le tout. Une carte garde le même élément pendant toute la manche. Tout nouveau fichier de `public/` doit aussi être déclaré dans `server.js`.

Les dessins SVG originaux sont dans `public/art.js`. DM Sans est servie localement depuis Fontsource sous licence OFL 1.1.
