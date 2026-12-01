# Butachimie — Ronde d'inspection

Jeu 3D dans le navigateur : un ouvrier parcourt librement l'usine Butachimie de Chalampé, au bord du Rhin, grimpe sur les passerelles et vérifie des points de contrôle. L'usine produit l'adiponitrile et l'hexaméthylènediamine, intermédiaires du nylon 6.6. Pensé d'abord pour l'iPhone (Safari, ajout à l'écran d'accueil), sans application native. Usage personnel.

## Lancer en local

Il faut Node.js 20 ou plus récent.

```bash
npm install
npm run dev
```

Ouvrir [http://127.0.0.1:4731](http://127.0.0.1:4731). **Mode mission** lance la ronde HCN, **Mode libre** la balade. Les deux marchent sans serveur.

- **ZQSD** (clavier français) ou **WASD** : marcher
- **Maj** : courir
- **Souris** : tourner la caméra (clic pour capturer le pointeur)
- **Espace** : sauter

Sur un écran tactile : joystick à gauche, glisser à droite pour la caméra, bouton **Saut**. Pousser le joystick à fond fait courir.

## Build statique

```bash
npm run build
npm run preview
```

Le dossier `dist/` contient le site statique, prêt à être déposé sur n'importe quel hébergeur.

## Multijoueur

Deux personnes créent ou rejoignent une partie avec un code de 4 caractères. Chacun voit le Jeff des autres : position, orientation, animation idle / marche / course, et le pseudo au-dessus du personnage. Le mouvement des autres est interpolé sur environ 120 ms pour rester fluide si un message arrive en retard.

La mission HCN reste **locale** : 10 vannes, compte à rebours de 5:00, chacun la joue de son côté. Le mode solo ne contacte pas le serveur. Si le serveur est absent, mal configuré, ou coupe en cours de route, la ronde continue seule.

### Lancer en local, deux onglets

Terminal 1 :

```bash
npm run server
```

Le serveur écoute sur `ws://0.0.0.0:4732` (santé HTTP : [http://127.0.0.1:4732/health](http://127.0.0.1:4732/health)).

Terminal 2 :

```bash
npm run dev
```

Ouvrir [http://127.0.0.1:4731](http://127.0.0.1:4731) dans deux onglets.

1. Choisir un pseudo.
2. Onglet A : **Créer une partie**. Le code s'affiche (par exemple `K7MQ`).
3. Onglet B : entrer le code, **Rejoindre**.
4. Les deux choisissent **Mode libre** ou **Mode mission**.
5. Marcher : l'autre Jeff suit, avec son pseudo. En jeu, le badge **Partie** copie le code.

En dev, sans variable d'environnement, le client utilise `ws://<hôte de la page>:4732`. Sur iPhone, ouvrir `http://<ip-du-mac>:4731` (même Wi-Fi) : le jeu appelle `ws://<cette-ip>:4732`. iOS peut demander l'accès au réseau local.

```bash
npm run test:multi
```

Ce script démarre le serveur, connecte deux clients WebSocket, et vérifie le code, le pseudo, la position, l'orientation, l'animation, l'interpolation et le départ d'un joueur.

Avec le jeu et le serveur déjà lancés, et Chrome installé :

```bash
node scripts/two-tabs.mjs
```

Deux navigateurs headless créent une partie, courent, et vérifient que l'autre onglet voit le Jeff, son pseudo, son orientation et l'animation de course.

### Variables d'environnement

| Variable | Où | Rôle |
| --- | --- | --- |
| `VITE_WS_URL` | build Vite / Vercel | URL WebSocket du client, par ex. `wss://butachimie-multi.onrender.com`. Absente en production : le menu dit que le multijoueur n'est pas configuré, le solo marche. |
| `PORT` | processus `npm run server` | Port HTTP + WebSocket. Défaut `4732`. Les hébergeurs le fournissent souvent eux-mêmes. |
| `HOST` | processus serveur | Interface d'écoute. Défaut `0.0.0.0`. |
| `GRACE_MS` | processus serveur | Délai avant d'oublier un joueur déconnecté (reprise Safari). Défaut `25000`. |

Sans rebuild, on peut forcer l'URL : `?ws=wss://hôte` dans l'adresse du jeu, ou `localStorage.setItem('butachimie-ws', 'wss://hôte')`. Priorité : paramètre `ws`, puis `localStorage`, puis `VITE_WS_URL`, puis le défaut de dev.

Une page **https** refuse `ws://` (contenu mixte, surtout Safari). Le serveur public doit être en **wss://**.

### Déployer le site (Vercel)

1. Pousser le dépôt.
2. Importer le projet sur [Vercel](https://vercel.com). Framework **Vite** : build `npm run build`, dossier `dist`.
3. Avant le build, régler `VITE_WS_URL` sur l'URL **wss** du serveur (Vercel → Settings → Environment Variables). Vite l'inscrit dans le JavaScript au build : un changement demande un nouveau déploiement.
4. `vercel.json` règle le cache. Le site reste statique : Vercel n'héberge pas le WebSocket.

### Déployer le serveur WebSocket

Le fichier `server/index.mjs` est un petit serveur Node (paquet `ws`). Il tient sur un service gratuit qui garde un processus allumé : [Render](https://render.com) (Web Service), Railway ou Fly.io.

Exemple Render :

1. New → Web Service, même dépôt.
2. Build : `npm install`. Start : `node server/index.mjs`.
3. Health check : `/health`.
4. Noter l'URL `https://…onrender.com` et mettre `VITE_WS_URL=wss://…onrender.com` sur Vercel (le `https` du tableau de bord devient `wss` pour le jeu).

Le serveur envoie un ping toutes les 15 secondes et n'utilise pas la compression WebSocket (`perMessageDeflate` désactivé) : Safari iPhone coupe sinon la socket. Si l'application passe en arrière-plan, le jeu reprend la même partie pendant environ 25 secondes, puis continue en solo.

Les instances gratuites s'endorment. Le premier **Créer** peut alors prendre jusqu'à une minute (le client réessaie). Un appel toutes les 10 minutes vers `https://<serveur>/health` limite les démarrages à froid.

## Ajouter le jeu à l'écran d'accueil de l'iPhone

1. Ouvrir l'adresse du site dans **Safari** (pas dans Chrome).
2. Tourner l'iPhone en **paysage** : c'est le format le plus confortable. Le portrait reste jouable.
3. Toucher le bouton **Partager** (carré avec une flèche).
4. Choisir **Sur l'écran d'accueil**.
5. Confirmer. L'icône **Butachimie** ouvre le jeu en plein écran, sans la barre de Safari.

Le site est une PWA : manifeste, icône Apple, `viewport-fit=cover` et marges pour l'encoche. Une fois visité en HTTPS, une partie des fichiers est gardée pour un relancement hors ligne.

## La ronde

Douze points de contrôle (vannes, passerelles, sphère, toit de la salle de contrôle, quai, wagon-citerne…). Le compteur **Contrôles** est en haut à gauche, la mini-carte en haut à droite. L'heure avance : le soleil se couche et les lampadaires s'allument. La progression est mémorisée dans le navigateur. **Rejouer** remet la ronde à zéro.
