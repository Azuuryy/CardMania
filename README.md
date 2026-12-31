# CardMania

Prototype multijoueur de jeux de cartes dans le navigateur. Un salon contient une table, une discussion et les paramètres choisis par son hôte.

## Lancer le jeu

Avec Node.js 22 ou plus récent, depuis la racine du dépôt, exécuter les commandes suivantes.

```sh
npm ci
npm start
```

Ouvrir [CardMania en local](http://127.0.0.1:3000). Choisir Président, créer le salon et ajouter un robot ou ouvrir le lien d’invitation dans une autre fenêtre privée. Le code de six caractères permet aussi de rejoindre le salon. Une fois la partie lancée, les nouvelles inscriptions sont fermées.

## Choisir une table

**Club** est le style initial. Depuis l’accueil, le salon ou la partie, ouvre **Paramètres → Style de table**, choisis un aperçu et clique sur **Appliquer**. Les autres joueurs gardent leur style. La préférence est enregistrée dans le navigateur. Les cartes sélectionnées et la partie restent en place.

**Essayer une table** lance une démo à quatre avec trois robots. **Réinitialiser** rétablit la donne de départ. Sur Club et Braise, les flèches indiquent le sens du jeu et l’avatar éclairé indique qui joue. Chaque éventail adverse affiche jusqu’à neuf dos. Le compteur donne toujours le nombre réel de cartes. La pioche est cliquable.

| Table  | Présentation                                            | Lien sur le port par défaut                  |
| ------ | ------------------------------------------------------- | -------------------------------------------- |
| Club   | Feutre vert, bord en relief, joueurs autour de la table | [Club](http://127.0.0.1:3000/?proto=club)    |
| Braise | Tapis orangé et reflets rouges                          | [Braise](http://127.0.0.1:3000/?proto=ember) |
| Pop    | Aplats et contours marqués                              | [Pop](http://127.0.0.1:3000/?proto=pop)      |
| Orbite | Perspective CSS et plateau lumineux                     | [Orbite](http://127.0.0.1:3000/?proto=orbit) |

**Atelier** ouvre les règles. Blocs déplie une règle sur place, Liste sépare la navigation et la modification, Flux présente les conditions et actions sur un fil vertical. Le choix de vue est indépendant de la table. Le rendu utilise le DOM, des SVG et des transformations CSS.

## Modèles

| Jeu            | Joueurs | Paramètres et règles                                                                                                                        |
| -------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Président      | 2 à 8   | Groupes de même taille, surenchère, passes, relance et classement. Rejouer après la fin applique les échanges automatiques selon les rangs. |
| Tarot          | 3 à 5   | 78 cartes, quatre enchères, appel à cinq, chien, écart, obligations de couleur et d’atout, plis et seuils du contrat.                       |
| Prisme         | 2 à 8   | Défausse par valeur ou couleur, joker, pioche, recyclage, inversion, saut de tour et Écho pour rejouer.                                     |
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

**Créer un jeu → Nouveau jeu → Phases** permet de partir de zéro. Les modèles du catalogue sont des données. Dans **Phases**, on peut aussi copier le déroulement d’un modèle sans changer le paquet ou les réglages. Vérifier la distribution, les jetons et le seuil après cette copie.

- Sans phase personnalisée, **Partie** fournit les commandes de base. Dans chaque phase, on peut les garder ou les remplacer par ses boutons.
- **Départ** prépare la table après la distribution. Les phases se suivent dans l’ordre choisi quand une action « Passer à la phase suivante » est exécutée. « Aller à la phase » vise une destination précise.
- Un bouton définit sa disponibilité, son libellé et l’événement qui déclenche ensuite les règles. Chaque action de sa liste a sa propre condition. Pour avancer le tour, ajouter « Passer au joueur suivant ».
- La bibliothèque propose des actions de transfert, des files de joueurs, des votes, des jetons et des comparaisons. Les opérations qui déplacent une sélection sont réservées aux boutons. Les autres sont aussi disponibles dans les règles conditionnelles. Les comparaisons de cinq cartes, la valeur des plis et les procédures de contrat restent des opérations du moteur.
- Une erreur pendant une séquence annule le coup entier. Un jeu peut toutefois avoir des phases sans issue. Tester une partie avant d’inviter le groupe.

**Exemple** · Pour jouer au poker fermé sans échange, ouvrir le modèle, choisir **Phases → Échange**, retirer cette phase et tester. Les deux tours de mise s’enchaînent. Les consignes sont du texte libre à adapter.

Ce sont des variantes de démonstration. Le tarot s’appuie sur le [règlement de la Fédération française de tarot](https://www.fftarot.fr/assets/documents/ReglementFFT_DonnesLibres.pdf) pour les valeurs et les obligations de jeu. Le résultat indique le contrat et son écart. La répartition entre partenaires, les arrondis officiels, les primes, les cas particuliers de chelem, la restriction d’entame après appel et les donnes à annuler ne sont pas automatisés. Les robots utilisent des choix simples. Les jetons sont fictifs.

## Construire une règle

1. Dans **Créer un jeu**, choisir un modèle ou **Nouveau jeu** pour partir sans règle.
2. Dans **Cartes**, définir les valeurs par ordre de force, les familles et les copies. Ajouter éventuellement une famille spéciale (atout, excuse ou joker).
3. Dans **Partie**, régler les mains, les réserves, les jetons et la gestion du tour. **Contrats** associe des points et des rôles aux cartes.
4. Dans **Règles**, ajouter ou dupliquer une règle. Choisir le déclencheur et combiner les conditions avec **Toutes** ou **Au moins une**. Cliquer sur **Si** pour inverser une condition. Les flèches changent la priorité.
5. Sélectionner **Tester la partie**, puis **Atelier** pour retrouver le brouillon. **Enregistrer** l’ajoute à **Mes jeux** dans le navigateur. Les règles peuvent aussi être modifiées dans le salon avant la distribution.

Exemple à partir de Prisme · Après une pose, si la valeur est 2 et que le sens est horaire, faire piocher trois cartes au suivant puis sauter son tour. Ajouter ces deux actions à la même règle. La vue de jeu indique les règles déclenchées.

Toutes les règles actives **Avant de jouer** doivent être satisfaites. Les autres sont évaluées dans l’ordre et voient les effets des précédentes. Une victoire ou un décompte final arrête la résolution. Un effet de pioche automatique ne redéclenche pas la règle de pioche. Les consignes libres sont informatives.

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

- Le serveur Node.js expose le site et le WebSocket `/ws` sur la même origine. Il valide les coups et transmet à chaque joueur uniquement sa propre main et l’état public.
- Par défaut, `HOST=127.0.0.1` et `PORT=3000`. L’adresse de boucle locale fonctionne uniquement sur la même machine. Pour une instance distante, prévoir un domaine HTTPS et un proxy qui transmet le nom d’hôte et les connexions WebSocket à ce processus. Adapter `HOST` à l’interface interne de l’hébergement.
- Les salons sont en mémoire dans un processus unique. Un redémarrage les efface. Une déconnexion conserve la place pendant 60 secondes après détection. Quitter ou dépasser ce délai renvoie les participants au salon.
- Prototype pour parties entre proches. Avant ouverture publique, prévoir des limites par adresse, de la modération, une stratégie de persistance et des tests de charge.

## Validation

```sh
npm test
npm run test:e2e
```

Le second test démarre un serveur temporaire et utilise Chrome installé localement via Playwright. La variable `BROWSER_CHANNEL` permet de choisir un autre canal installé. Les captures restent dans `.test-output/`.

Le serveur et les essais locaux partagent `public/engine.js` et `public/rules.js`. Les modèles dans `public/games.js` sont des configurations sérialisables. Le serveur valide les paramètres dans `game.js` et transmet les états privés dans `server.js`. L’atelier est dans `public/studio.js`, le rendu de la table dans `public/table.js` et les parcours dans `public/app.js`. Les dessins SVG originaux sont dans `public/art.js`. DM Sans est servie localement depuis Fontsource sous licence OFL 1.1.
