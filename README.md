# Tour de Plage 🏖️🚴

Transposition en **PWA** du jeu de plage « Tour de France » : chaque joueur, à son tour,
donne une pichenette à sa bille sur un circuit tracé dans le sable, avec montées,
descentes, virages relevés et tunnels. Le premier à franchir la ligne d'arrivée gagne l'étape.
Si la bille sort du circuit, elle revient à sa place et le joueur passe son tour.

Ambiance : plage californienne au coucher du soleil, mer animée, palmiers, poste de
secours, et outils de plage géants en plastique (seau, pelle, râteau, châteaux de sable).

## Jouer

```bash
npm install
npm run dev      # serveur de dev (accessible depuis le téléphone sur le réseau local)
npm run build    # build de production dans dist/ (avec service worker)
npm run preview  # tester le build
```

Sur téléphone : ouvrir l'URL puis « Ajouter à l'écran d'accueil » (ou le bouton
**Installer** du menu) pour l'utiliser en plein écran et hors ligne.

## Contrôles

| Action | Tactile | Souris |
| --- | --- | --- |
| Tirer (mode *Ressort*, par défaut) | tirer le doigt vers l'arrière comme le ressort d'un flipper, puis lâcher : la bille part à l'opposé | cliquer-tirer |
| Tirer (mode *Pichenette*) | glisser vite un doigt dans la direction voulue | cliquer-glisser |
| Puissance | tension du ressort, vitesse du geste (*Pichenette*) ou longueur du glissé (*Précision*) | idem |
| Changer de mode | bouton en bas de l'écran ou Options | idem |
| Annuler un tir | ramener le doigt au départ (*Ressort*) ou le garder immobile avant de lever (*Pichenette*) | idem |
| Pivoter la caméra | deux doigts qui tournent, ou ⟲ ⟳ | clic droit + glisser |
| Zoomer | pincer | molette |
| Vue d'ensemble | ◎ ou toucher la mini-carte | idem |

## Modes

- **Solo** : contre 1 à 3 IA de niveau *Débutant*, *Confirmé* ou *Champion*.
  L'IA simule des centaines de tirs avec le même moteur physique que le jeu, puis
  exécute le meilleur avec une imprécision qui dépend de son niveau (le Champion
  privilégie aussi les tirs « sûrs »).
- **Multijoueur** : 2 à 4 joueurs sur le même écran (le téléphone passe de main en main),
  humains et IA mélangeables.

## Circuits

- **Santa Monica Sprint** — court : une bosse, un tunnel.
- **Malibu Classic** — un col, un tunnel, une épingle.
- **Huntington Pro** — le mur, deux tunnels, des chicanes.

Les circuits sont décrits dans `src/game/tracks.js` (points `[x, z, hauteur]`,
tunnels et arrivée repérés par index de point) : facile d'en ajouter.

## Architecture

```
src/
  game/      logique pure, sans rendu (testable sous Node)
    Track.js     échantillonnage du circuit, projection (s, d), pente, courbure
    physics.js   roulement sur sable, pente, bourrelets, sorties, chocs entre billes
    ai.js        IA par simulation de tirs (3 niveaux)
    game.js      tours de jeu, pénalités, arrivée, classement
    tracks.js    définition des circuits
  scene/     rendu Three.js
    sand.js         shader sable (grain, rides, sable mouillé, paillettes)
    environment.js  ciel couchant, mer (vagues, reflets, écume), lumières, plage
    track3d.js      piste balayée, tunnels, banderoles, drapeaux du GPM
    props.js        seau, pelle, râteau, châteaux, parasol, palmiers, poste de secours
    pieces.js       billes-maillots, marqueur, flèche de visée
    cameraRig.js    caméra de poursuite / vue d'ensemble
  ui/        geste pichenette, sons générés (WebAudio)
  main.js    interface et boucle de jeu
```

Physique : une sortie de piste se produit si la bille frappe un bourrelet trop fort,
ou si elle prend un virage trop vite (l'effort centripète dépasse ce que le bourrelet
peut fournir). Dans les tunnels, impossible de sortir.

## Déploiement

Le workflow `.github/workflows/deploy.yml` publie `dist/` sur GitHub Pages à chaque push
sur `main` (activer *Settings → Pages → Source : GitHub Actions*).
