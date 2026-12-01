# Butachimie — Ronde d'inspection

Jeu 3D dans le navigateur : un ouvrier parcourt librement l'usine Butachimie de Chalampé, au bord du Rhin, grimpe sur les passerelles et vérifie des points de contrôle. L'usine produit l'adiponitrile et l'hexaméthylènediamine, intermédiaires du nylon 6.6. Pensé d'abord pour l'iPhone (Safari, ajout à l'écran d'accueil), sans application native. Usage personnel.

## Lancer en local

Il faut Node.js 20 ou plus récent.

```bash
npm install
npm run dev
```

Ouvrir [http://127.0.0.1:4731](http://127.0.0.1:4731). Le bouton **Jouer** lance la ronde.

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

## Déployer sur Vercel

1. Pousser le dépôt sur GitHub (ou un autre git).
2. Importer le projet sur [Vercel](https://vercel.com). Le framework **Vite** est détecté : build `npm run build`, dossier de sortie `dist`.
3. `vercel.json` règle le cache des fichiers. Aucune variable d'environnement n'est nécessaire.

En ligne de commande, depuis le dossier du projet : `npx vercel`.

## Ajouter le jeu à l'écran d'accueil de l'iPhone

1. Ouvrir l'adresse du site dans **Safari** (pas dans Chrome).
2. Tourner l'iPhone en **paysage** : c'est le format le plus confortable. Le portrait reste jouable.
3. Toucher le bouton **Partager** (carré avec une flèche).
4. Choisir **Sur l'écran d'accueil**.
5. Confirmer. L'icône **Butachimie** ouvre le jeu en plein écran, sans la barre de Safari.

Le site est une PWA : manifeste, icône Apple, `viewport-fit=cover` et marges pour l'encoche. Une fois visité en HTTPS, une partie des fichiers est gardée pour un relancement hors ligne.

## La ronde

Douze points de contrôle (vannes, passerelles, sphère, toit de la salle de contrôle, quai, wagon-citerne…). Le compteur **Contrôles** est en haut à gauche, la mini-carte en haut à droite. L'heure avance : le soleil se couche et les lampadaires s'allument. La progression est mémorisée dans le navigateur. **Rejouer** remet la ronde à zéro.
