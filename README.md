# CardMania

Prototype multijoueur de jeux de cartes dans le navigateur. Un salon contient une table, une discussion et les paramètres choisis par son hôte.

## Lancer le jeu

Avec Node.js 22 ou plus récent, depuis la racine du dépôt, exécuter les commandes suivantes.

```sh
npm ci
npm start
```

Ouvrir [CardMania en local](http://127.0.0.1:3000). Choisir Président, créer le salon et ajouter un robot ou ouvrir le lien d’invitation dans une autre fenêtre privée. Le code de six caractères permet aussi de rejoindre le salon. Une fois la partie lancée, les nouvelles inscriptions sont fermées.

## Modèles

| Jeu         | Joueurs | Ce que le serveur applique                                                                                                                                                                                                   |
| ----------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Président   | 2 à 8   | Distribution de tout le paquet, groupes de même taille, surenchère, passes et relance. La manche finit au premier gagnant. Pas de rangs ni d’échanges entre manches.                                                         |
| Tarot       | 3 à 5   | 78 cartes, chien de 6 ou 3 cartes, prise facultative du chien suivie d’un écart, une carte par joueur et collecte des plis. Les joueurs gèrent les annonces, la légalité des cartes, le choix du gagnant du pli et le score. |
| Prisme      | 2 à 8   | Défausse par valeur ou couleur, pioche, recyclage, effets configurables et victoire à main vide.                                                                                                                             |
| Table libre | 1 à 8   | Pioche, pose, ramassage, tours facultatifs et gestion du pot à l’amiable. Pas de robot.                                                                                                                                      |

Les robots appliquent des choix simples. Au tarot, les humains décident qui ramasse les plis. Les jetons sont fictifs. Chaque joueur peut encaisser le pot, selon les conventions de la table.

## Créer une variante

Avec **Créer un jeu**, choisir un modèle, modifier les valeurs et familles du paquet (hors tarot), les jetons, puis les options propres au modèle. Par exemple, dans Prisme, associer la valeur 2 à la pioche de deux cartes et désactiver l’inversion. Chaque effet demande une valeur distincte. L’effet est déclenché à la pose, sauf sur la dernière carte gagnante. Le joueur qui reçoit des cartes garde son tour.

**Mes jeux** conserve les variantes dans le navigateur. L’hôte peut les ajuster dans son salon avant la distribution. Les invités reçoivent ces paramètres. Les consignes en texte libre sont des indications pour les joueurs. Le moteur ne les interprète pas.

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

La logique de jeu est dans `game.js`, le transport dans `server.js`, les modèles partagés dans `public/games.js` et le client dans `public/app.js`. Les dessins SVG originaux sont dans `public/art.js`. DM Sans est servie localement depuis Fontsource sous licence OFL 1.1.
