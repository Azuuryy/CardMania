# CardMania

Prototype multijoueur de jeux de cartes dans le navigateur. Un salon contient une table, une discussion et les paramètres choisis par son hôte.

## Lancer le jeu

Avec [Node.js 22.13 ou plus récent](https://nodejs.org/download/release/v24.13.1/docs/api/sqlite.html), depuis la racine du dépôt, exécuter les commandes suivantes.

```sh
npm ci
npm start
```

Ouvrir [CardMania en local](http://127.0.0.1:3000). Cliquer sur **Créer un salon**, inviter les autres joueurs puis utiliser **Choisir un jeu**. L’hôte peut changer de jeu dans le salon sans perdre les invités ni les messages. Le catalogue permet aussi de commencer avec un jeu déjà sélectionné. Le code de six caractères permet aussi de rejoindre le salon. En fin de manche, **Retour au salon** ramène tout le monde au même endroit, avec le même code, la discussion et le jeu choisi. L’hôte peut aussi cliquer sur **Rejouer** pour redistribuer immédiatement.

Pour regarder, sélectionner **Spectateur** en rejoignant le salon. Une personne qui arrive en cours de partie ou à une table complète devient automatiquement spectatrice. Jusqu’à 24 spectateurs peuvent suivre la table et discuter sans occuper de place. Les mains privées et partagées restent cachées. Cliquer sur l’œil pour voir qui regarde.

Dans le salon, **Prendre une place** permet de rejoindre la prochaine partie et **Passer en spectateur** libère le siège. L’hôte peut passer en spectateur depuis son avatar en confiant le salon à un autre joueur connecté. Le salon ferme quand le dernier joueur humain le quitte.

Dans **Paramètres → Audio**, la musique accompagne les menus et les parties. Par défaut, les trois morceaux se suivent à 30 % du volume. Choisir un titre pour le répéter ou décocher **Musique** pour couper la lecture. Selon le navigateur, elle commence au premier clic ou appui sur une touche.

## Choisir une table

**Club** est le style initial. Depuis l’accueil, le salon ou la partie, ouvre **Paramètres → Style de table**, choisis un aperçu et clique sur **Appliquer**. Les autres joueurs gardent leur style. Le style est enregistré avec tes préférences personnelles. Les cartes sélectionnées et la partie restent en place.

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

### Enchaîner les manches

À la fin d’une manche, une feuille de score s’affiche sur la table avec le gagnant, le détail du décompte, les points de la manche et le total de chacun. L’hôte lance la **Manche suivante** : les totaux sont conservés et le joueur suivant commence. **Retour au salon** arrête la partie et remet les scores à zéro.

Dans **Règles → Règles de table → Fin de partie**, choisir un score à atteindre. La partie s’arrête à la fin de la manche où un joueur ou une équipe l’atteint, avec un écran de victoire. Une égalité en tête se départage par une manche de plus. **Nouvelle partie** repart de zéro. À 0, les manches s’enchaînent sans limite. La Belote se joue en 1 000 points, les autres modèles sans limite.

Le décompte suit le jeu. Au tarot, chaque adversaire paie ou reçoit la mise du contrat. À la belote, chaque équipe marque ses points, et un contrat chuté les donne tous en face. Les jeux à jetons comptent les jetons gagnés ou perdus, le Président les places, les autres jeux les victoires. Pendant la manche, **Preneur** et **Défense** s’affichent sous les noms. Un partenaire appelé reste secret jusqu’au décompte.

### Jouer en équipes

Les formats font partie des règles. Dans **Règles → Autour de la table**, cocher ceux que le jeu autorise. Dans le salon, l’hôte choisit l’un d’eux sous le nom du jeu. Chaque place doit être occupée avant le lancement. Cliquer sur une place libre permet de s’y asseoir ou d’y ajouter un robot. L’hôte peut aussi cliquer sur un joueur pour le déplacer, l’échanger ou le retirer, ou mélanger les groupes. Les places restent fixes jusqu’au retour au salon.

Dans **Règles → Règles de table → Mains des coéquipiers**, **Voir les cartes de ses coéquipiers** affiche leurs mains en lecture seule au-dessus de leur portrait. Survoler ou toucher une carte l’agrandit. Pendant son tour, la carte que choisit un joueur se soulève : ses coéquipiers la voient si les mains sont partagées, les autres voient seulement le nombre de cartes choisies. Cette règle est désactivée par défaut. Les paquets à l’aveugle restent cachés. Une victoire directe ou la première place donne la victoire à l’équipe du gagnant. Le décompte des points additionne les scores des membres. Les mises et les jetons restent individuels.

Pour créer une carte, ouvrir **Créer un jeu → Tilt ! → Cartes → Carte action**. La carte et sa règle sont ajoutées tout de suite. Donner un nom comme « Feu », choisir **Faire piocher au suivant**, indiquer 3 et choisir un pictogramme. L’action possède son propre identifiant et peut être renommée sans casser la règle. Elle se décline par couleur ou se joue en joker. Dans un jeu classique, elle peut aussi être liée à une carte existante, comme le huit du 8 américain. Cliquer sur une couleur permet de changer son nom et sa teinte. Enregistrer pour retrouver la variante dans **Mes jeux** sur ce navigateur. Les pictogrammes proviennent de [Lucide](https://lucide.dev/) et sont servis localement avec leur [licence](/icons-license).

L’atelier montre les règles comme une carte : ce qui permet de poser, ce qui se passe à chaque moment, puis la fin et les points. Les jeux à phases montrent leurs coups et les liens entre les phases. Cliquer sur un élément l’ouvre dans le panneau de droite. **Jouer avec** envoie le jeu au salon sans l’enregistrer.

### Essayer la pioche et les réactions

Ouvrir `/?exemple=reactions` dans un nouvel onglet pour modifier **Tilt ! · Réactions** ou `/?exemple=reactions&jouer` pour jouer avec les robots. **Jouer avec** permet de choisir cette variante en salon. Les 16 modèles gardent leurs propres règles.

- **Partie → Pioche** permet de limiter la pioche aux effets, de piocher librement ou seulement sans pose légale. Choisir ensuite la fin du tour, la dernière carte reçue, toute pose légale ou la pioche jusqu’à une pose possible. « Terminer mon tour » évite de se coucher.
- **Règles → Quand je pose** → carte action → **Faire piocher au suivant**. Cocher **Cumulable** pour ouvrir **Réponses autorisées**. Activer le cumul sur les cartes de réponse, puis les cocher sur la carte qui accepte ces réponses. Le choix est indépendant dans chaque sens. Dans l’exemple, Pioche double accepte une autre Pioche double ou Onde (+4). Seule Onde répond à Onde. La suite +2, +2, +4 impose donc huit cartes si personne ne répond. Décocher la réponse facultative oblige à répondre quand c’est possible.
- **Contestable** est indépendant de **Cumulable**. Ajouter des conditions avec **+ Condition** puis choisir **Toutes les conditions** ou **Au moins une condition**. La main est vérifiée avant la pose. La carte posée compte dans la taille de la main mais ne sert jamais de preuve pour la couleur, la valeur ou le type de carte. Pour chaque verdict, **+ Sous-action** ajoute un effet immédiat du catalogue. Les effets se jouent dans l’ordre avant le règlement de la pioche et du tour. Lui seul peut contester, avant d’accepter ou de répondre. Le serveur conserve le verdict en privé jusqu’à la contestation.
- **Voir la main d’un joueur** montre les cartes en éventail sur la table pendant la durée choisie. En règle ordinaire, choisir le voisin suivant ou précédent dans le sens du jeu. En contestation, choisir qui regarde la main de l’autre. Les autres sièges ne reçoivent que le nombre de cartes pour cette animation. Quand le joueur qui conteste regarde la main de l’auteur, il voit les cartes à la pose, sans la carte jouée ni les cartes piochées depuis. Pour les autres consultations, la main est figée au moment de l’effet. Cliquer sur le décompte pour la ranger plus tôt sur son écran.
- Dans l’exemple, le joueur qui conteste voit la main de l’auteur pendant cinq secondes. Si l’auteur d’Onde avait la couleur, il pioche quatre cartes. Sinon, le joueur qui conteste pioche le cumul et deux cartes de plus, puis perd son tour. Seul le dernier ajout est contesté. Les pioches précédentes restent dues et la couleur choisie reste active. Essayer `/?exemple=reactions&contestation=justifiee` ou `/?exemple=reactions&contestation=refusee` pour commencer directement à ce moment.
- **Règles → Règles de table → Annonce obligatoire** permet de définir l’annonce, son seuil, son délai, les joueurs autorisés à signaler et les pénalités. Dans l’exemple, clique sur « Une carte ! » avant la pose, même avant de sélectionner la carte. Seule une pose qui te laisse une carte publie l’annonce. Piocher ou passer annule la préparation. Après la pose, il est trop tard. Le bouton « Contester » reste visible et s’active en cas d’oubli jusqu’au prochain coup. Les deux cartes de pénalité ne changent ni le tour ni le cumul en cours.

Ces options avancées concernent le tour par tour sans phases. Le cumul et la contestation demandent au moins deux joueurs et une défausse remplacée. Chaque réponse porte sur une seule carte action. Les réactions en cours restent en mémoire, les choix de règles suivent le fichier de variante.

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

## Tours, coupes et passes

Dans **Règles → Règles de table → Tours, passes et coupes** ou **Partie → Passer son tour**, les jeux au tour par tour avec au moins deux joueurs, sans phases, qui remplacent la pile à chaque pose proposent les options suivantes.

- **Coupe hors tour** est désactivée par défaut. Choisir la reprise après la personne qui coupe ou après la première pose de la série. Si A joue, C coupe et D coupe à son tour, la reprise se fait après D ou après A, dans le sens courant.
- **Autoriser la coupe sur sa propre carte** permet de couper juste après sa propre pose, avant que le joueur suivant réponde. Par exemple, avec deux 5 rouges, poser le premier puis sélectionner le second et cliquer sur **Couper**. La case est décochée par défaut. Un cumul en attente reste réservé au joueur visé.
- **Carte identique** demande aussi la même famille ou couleur. Prévoir plusieurs exemplaires de la carte. **Même valeur ou même action** autorise une autre famille si les conditions de pose le permettent. Sélectionner une carte puis **Couper**, ou la déposer directement. La coupe porte sur une carte seule et reste possible jusqu’à la réponse du joueur suivant. Le serveur accepte le premier coup valide reçu pour la révision en cours.
- **Passer un tour** autorise un retour dans le même pli. **Passer jusqu’à la relance** écarte le joueur du pli en cours. **Se coucher** retire le joueur jusqu’à la prochaine distribution. **Forfait** termine la manche en faveur des adversaires. Ces deux derniers choix demandent confirmation et laissent les joueurs dans le salon.
- Dans les jeux à phases, modifier le coup concerné. Au poker, le retrait de la manche exclut le joueur des mises suivantes, des échanges et du partage du pot. La parole avance uniquement la file des joueurs.

Le modèle **Président** autorise des groupes de même taille et de valeur égale ou supérieure. Deux poses consécutives de même valeur déclenchent la règle **Même valeur ou tour sauté**. Après deux 9, le suivant doit fournir un 9. S’il ne le peut pas, lui seul saute son tour et reste dans le pli. La contrainte disparaît et le joueur suivant peut monter ou fermer avec un 2. Une paire posée en une fois compte pour une pose. Le 2 vide la pile et son auteur relance, ou le prochain joueur encore en lice si l’auteur vient de finir. Ces effets sont modifiables dans **Quand je pose**.

## Construire une règle

1. Dans **Créer un jeu**, choisir un modèle ou **Nouveau jeu** pour partir sans règle. Cliquer sur le titre pour renommer le jeu. Entrée ou un clic ailleurs valide le nom dans le brouillon. Échap annule la saisie.
2. Dans **Cartes**, chaque valeur est une case. Taper une valeur puis Entrée l’ajoute, un collage de plusieurs valeurs crée plusieurs cases, la croix la retire. Glisser une case ou utiliser les flèches du clavier change sa force. Ajouter au besoin une couleur, une famille spéciale (atout, excuse ou joker) ou des exemplaires. Les quantités sont des entiers positifs. Le compteur du paquet inclut les cartes action, multipliées par le nombre de familles sauf pour les jokers. Pour un grand paquet, choisis une taille de main dans **Partie** afin de conserver le reste dans la pioche.
3. **Partie** montre la table au début de la manche : cliquer sur la main, la pioche, la défausse, la réserve ou les jetons pour les régler. **Contrats** associe des points et des rôles aux cartes et règle les enchères.
4. Dans **Règles**, cliquer sur **+** dans la zone voulue, ou sur **Autre moment**. Combiner les conditions avec **Toutes** ou **Au moins une**. Cliquer sur **Si** pour inverser une condition.
5. Sélectionner **Tester**, puis **Atelier** pour retrouver le brouillon. **Enregistrer** l’ajoute à **Mes jeux** dans le navigateur. Les règles peuvent aussi être modifiées dans le salon avant la distribution.

Dans Tilt !, choisir la carte action « Pioche double » et modifier son effet. Elle peut par exemple faire piocher trois cartes au suivant puis sauter son tour si le jeu tourne dans le sens horaire. Ajouter ces deux actions à la même règle. La vue de jeu indique les règles déclenchées.

Toutes les règles de **Je peux poser si** doivent être satisfaites. Les règles **universelles** évaluent leurs conditions sur le même état avant les effets ordonnés. L’éditeur et le serveur bloquent les conflits détectés, par exemple passer et rejouer sur le même événement. Le contrôle est prudent et peut refuser des conditions complexes qu’il ne sait pas distinguer.

Les numéros donnent l’ordre des règles. Sous le titre du panneau, les flèches le changent, l’interrupteur désactive la règle et les pictogrammes la dupliquent ou la suppriment. **Et après cette règle** choisit son ordre d’exécution. Une règle **ordonnée** laisse continuer les suivantes, qui voient ses effets. Une règle **prioritaire** interrompt la suite si elle se déclenche. Quand une valeur, une couleur ou une carte action disparaît, ses règles sont désactivées. Rétablir la valeur ou choisir une autre cible les réactive, sauf si elles étaient déjà désactivées manuellement.

Une victoire ou un décompte final arrête la résolution. Un effet de pioche automatique ne redéclenche pas la règle de pioche. Les consignes libres sont informatives.

Le moteur contrôle la structure et les limites de chaque configuration. Des règles contradictoires peuvent tout de même bloquer une partie. Les robots ne cherchent pas toutes les combinaisons possibles. Ils sont proposés pour les jeux au tour par tour sans collecte manuelle.

## Préférences et SQLite

Au premier démarrage, le serveur crée `data/cardmania.sqlite`. Pour changer de chemin, définir `CARDMANIA_DB` avant de lancer Node. Les tests navigateur utilisent `:memory:`.

Le profil (pseudo et avatar), le style de table, le son, les animations, le choix de masquer le conseil d’animation et le tri automatique sont associés à un cookie anonyme de ce navigateur. Au chargement, CardMania reprend les anciennes préférences présentes sur la même origine et garde une copie locale en cas de coupure. Les changements en attente sont renvoyés au prochain chargement. Sans le cookie, les anciennes données du serveur ne sont plus accessibles. Il n’y a pas de synchronisation entre appareils.

Les variantes de **Mes jeux** restent dans le navigateur. Les salons, les discussions et les parties restent en mémoire.

## Image Docker

Depuis le dépôt, lancer `docker compose up --build -d` pour essayer l’image en local sur [le port 3202](http://127.0.0.1:3202). Le fichier Compose laisse ce port accessible uniquement depuis le PC et monte le volume nommé `cardmania-data` dans `/app/data` pour conserver SQLite. L’image seule écoute sur `0.0.0.0:3000`. Lancer une instance unique, les salons vivent en mémoire.

## Déploiement continu

[GitHub Actions](https://github.com/Azuuryy/CardMania/actions/workflows/cardmania.yml) teste les pull requests et les pushs sur `main` avec Node 22 et Chrome. Pour la tête de `main`, le workflow construit une image Linux amd64, la lance et vérifie les ressources et la création d’un salon WebSocket. Il publie ensuite sur GHCR avec le jeton temporaire de GitHub Actions.

- `ghcr.io/azuuryy/cardmania:main` suit la dernière publication réussie.
- `ghcr.io/azuuryy/cardmania:sha-<SHA complet>` identifie une révision pour revenir en arrière. Pour figer exactement une image, utiliser son digest.

### Choisir la vitesse de publication

Par défaut, les sept suites Chrome se répartissent sur trois machines en parallèle. Le workflow attend la réussite des trois groupes avant de publier. Pour reproduire un groupe en local, lancer `npm run test:e2e:browser`, `npm run test:e2e:table` ou `npm run test:e2e:studio`. La commande `npm run test:e2e` les enchaîne toutes.

Pour publier la dernière révision de `main` sans les tests Chrome, ouvrir **Actions → CardMania → Run workflow**, sélectionner **main**, cocher **Publication rapide sur main (sans tests Chrome)** et confirmer. La même opération est possible avec GitHub CLI depuis le dépôt.

```sh
gh workflow run cardmania.yml --ref main -f fast=true
```

Cette option est réservée au lancement manuel sur `main`. Les tests Node, la validation Compose, les contrôles de l’image (HTTP, SQLite, ressources et WebSocket) et la vérification de la révision après déploiement restent actifs. Un défaut d’interface peut donc passer en production. Le redéploiement ferme les salons en mémoire.

Un push normal lance déjà le workflow complet. Pour éviter deux déploiements, ne pas lancer le mode rapide en parallèle. Pour un push direct prévu en mode rapide, inclure [`[skip ci]`](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/skip-workflow-runs) dans le message du dernier commit, pousser sur `main`, puis lancer le workflow manuel. Ce marqueur seul suspend les workflows automatiques du push et ne publie rien. Éviter ce marqueur sur une pull request.

### Première installation sur Coolify

1. Si le [package](https://github.com/users/Azuuryy/packages/container/package/cardmania) est privé, [connecter le serveur au registre](https://coolify.io/docs/applications/builds/docker-registries) `ghcr.io` avec un compte qui peut lire le package et un [jeton GitHub classique](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry) limité à `read:packages`.
2. Créer une application [Docker Image](https://coolify.io/docs/applications/deployments/docker-image) sur le serveur cible. Choisir `ghcr.io/azuuryy/cardmania`, tag `main`, port interne `3000`, une instance et aucun port publié sur l’hôte. L’image définit déjà `HOST`, `PORT` et le contrôle de santé `/healthz`.
3. Définir le domaine HTTPS de l’application. Si la route wildcard du tunnel pointe déjà vers le proxy Coolify en HTTP, désactiver la redirection HTTP vers HTTPS de la ressource pour éviter une boucle. Consulter le [guide du tunnel avec proxy](https://coolify.io/docs/integrations/networking/cloudflare/tunnels/all-resource) pour les autres configurations.
4. Avant de déployer, ajouter un [volume persistant](https://coolify.io/docs/core/persistent-storage/storage-mounts/overview) nommé `cardmania-data` avec `/app/data` comme destination. Le répertoire entier doit être accessible en écriture à l’utilisateur `node` du conteneur. Conserver ce volume lors des redéploiements.
5. Cliquer sur **Deploy**. Vérifier `/healthz` et ouvrir une invitation dans une deuxième fenêtre. Les connexions WebSocket utilisent `/ws` sur ce même domaine.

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

Le serveur et les essais locaux partagent `public/engine.js` et `public/rules.js`. Les modèles dans `public/games.js` sont des configurations sérialisables. Le serveur valide les paramètres dans `game.js` et transmet les états privés dans `server.js`. L’atelier est dans `public/studio.js` (panneau et onglets), `public/workshop.js` (phases et coups), `public/mapview.js` (carte), `public/packview.js` (pages Cartes, Partie et Contrats), `public/tokens.js` (cases), `public/pack.js` (changements du paquet et du barème) et `public/rulemap.js` (lecture des règles en phrases). Le fichier d’échange est décrit dans `public/gamefile.js`, la partie locale et le texte des règles dans `public/table.js` et les parcours dans `public/app.js`.

La table est dans `public/scene/` : `layout.js` calcule les positions, `motion.js` anime les cartes, `faces.js` les dessine, `center.js` traduit l’état du jeu en affichage, `input.js` gère la souris, le doigt et le clavier, `lobby.js` place les joueurs du salon autour de la même table, `scene.js` relie le tout. Une carte garde le même élément pendant toute la manche. Tout nouveau fichier de `public/` doit aussi être déclaré dans `server.js`.

Les dessins SVG originaux sont dans `public/art.js`. DM Sans est servie localement depuis Fontsource sous licence OFL 1.1.
