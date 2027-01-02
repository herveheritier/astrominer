# Astro-Mineur

Jeu spatial jouable dans le navigateur, rendu avec **WebGL pur** (WebGL 1, shaders et meshes écrits à la main). Aucune bibliothèque, aucun moteur et aucune ressource externe : ni image, ni police, ni fichier audio. Les effets sonores sont synthétisés avec Web Audio.

## Lancer le jeu

- Ouvrir `index.html` dans un navigateur récent (Chrome, Edge, Firefox, Safari).
- Ou servir le dossier localement :

```bash
python3 -m http.server 8000
# puis ouvrir http://localhost:8000/
```

## Publication sur GitHub Pages

Le fichier `.github/workflows/pages.yml` vérifie la syntaxe JavaScript, copie les fichiers du jeu dans un dossier `_site` (aucune compilation n’est nécessaire), puis publie le site sur GitHub Pages à chaque envoi sur la branche `main`.

Mise en place, une seule fois :

1. Envoyer le dépôt sur GitHub (`git push origin main`).
2. Dans le dépôt GitHub : **Settings → Pages → Build and deployment → Source**, choisir **GitHub Actions**.
3. Le site est ensuite disponible à l’adresse `https://<utilisateur>.github.io/<dépôt>/` (ici `https://herveheritier.github.io/astrominer/`).

Le déploiement peut aussi être lancé à la main depuis l’onglet **Actions** (`Déployer sur GitHub Pages` → *Run workflow*).

## Principe

Vous êtes un astro-mineur amarré à la station **Kepler-7**, au centre du secteur.

1. **Extraire** : détruisez les météores (fer, titane, éther) avec la foreuse à plasma. Au départ, le vaisseau n’a ni champ tracteur ni système de freinage : il faut acheter ces modules à la station, puis monter leur niveau (jusqu’à 4) pour qu’ils soient de plus en plus efficaces. Sans champ tracteur, il faut approcher le vaisseau des éclats pour les charger.
2. **Échanger** : revenez à la station pour vendre les minerais, acheter du carburant, réparer la coque et améliorer le vaisseau.
3. **Améliorer** : soute magnétique, foreuse, réacteur ionique, réservoir auxiliaire, champ tracteur et système de freinage.

La soute a une capacité limitée (25 unités au départ, jusqu’à 85 unités avec les améliorations). Le carburant est consommé par la poussée, le freinage et la postcombustion. Si le carburant est épuisé, un remorquage d’urgence (touche `R`) ramène le vaisseau à la station contre 25 % de la cargaison.

### Univers torique

Le secteur mesure 4 400 × 3 200 unités. Tous ses bords sont reliés au bord opposé : le vaisseau, les météores, les éclats, les tirs, la caméra et les nébuleuses se raccordent sans couture. Le marqueur de Kepler-7 et la carte indiquent toujours le chemin le plus court à travers le tore.

## Commandes

| Action | Touches |
| --- | --- |
| Pousser | `Z` (AZERTY) / `W` (QWERTY) ou `↑` |
| Freiner / reculer (nécessite le système de freinage) | `S` ou `↓` |
| Tourner | `Q` (AZERTY) / `A` (QWERTY) à gauche, `D` à droite (ou `←` / `→`) |
| Tirer | `Espace` (maintenir) |
| Postcombustion | `Maj` + pousser |
| Accoster | `E` à portée de Kepler-7, à vitesse réduite |
| Remorquage d’urgence | `R` quand le carburant est épuisé |
| Pause | `Échap` ou `P` |

Les touches sont lues par position physique (`e.code`) : `ZQSD` sur AZERTY et `WASD` sur QWERTY fonctionnent tous les deux.

### Manette (Gamepad API, mappage standard)

| Action | Commande |
| --- | --- |
| Piloter | Stick gauche ou croix directionnelle |
| Tirer | Gâchette droite (`RT`) ou `A` |
| Postcombustion | Gâchette haute (`RB`), maintenue avec la poussée, ou `B` |
| Accoster | Bouton de gauche (`X` sur Xbox, `□` sur PlayStation, `Y` sur Nintendo) à portée de Kepler-7 |
| Remorquage d’urgence | `Y` quand le carburant est épuisé |
| Pause / reprendre | `Start` |
| Menus (titre, station, pause) | Stick ou croix pour choisir (maintien : défilement), `A` pour valider, `B` pour quitter la pause ou la station |

La manette est lue à chaque image ; elle peut être branchée ou débranchée en cours de partie.

### Mobile (écran tactile)

Sur un appareil tactile, des commandes virtuelles apparaissent en vol et le HUD devient compact pour laisser le maximum de place à l’aire de jeu.

| Action | Commande |
| --- | --- |
| Piloter, pousser, freiner | Stick virtuel à gauche : penché à gauche ou à droite pour tourner, vers le haut pour pousser, vers le bas pour freiner |
| Tirer | Bouton `Tirer` à droite (maintenir) |
| Postcombustion | Bouton `Postcomb.` maintenu avec le stick vers le haut |
| Accoster | Bouton `Accoster` à portée de Kepler-7, à vitesse réduite |
| Pause / reprendre | Bouton `Pause` en haut à droite |
| Menus (titre, station, pause) | Toucher les boutons ; les listes défilent au doigt |

Sur mobile, la carte et la barre d’aide sont masquées pendant le vol. Le panneau d’état se réduit à trois barres fines et au solde de crédits, dans le coin en haut à gauche. Les écrans titre, station et pause gardent leurs boutons tactiles et se compactent pour les petits écrans.

## Fonctionnalités

- Rendu WebGL : fond spatial procédural et périodique (étoiles, nébuleuses), formes et halos lumineux, particules, poussière spatiale entraînée par le sillage du vaisseau, des météores et des tirs, tremblement de caméra.
- Station animée : anneau orbital, bras rotatifs, modules et balises.
- Trois minerais avec prix, dureté, rendement et apparence propres ; les zones éloignées contiennent davantage d’éther.
- Météores destructibles avec indicateur d’intégrité, éclats aimantés et soute plafonnée.
- Économie complète : vente à l’unité ou en totalité, carburant à l’unité ou plein, réparation, quatre modules évolutifs sur plusieurs niveaux.
- Coque, dégâts de collision, récupération après destruction, remorquage.
- Carte torique, marqueur de station, alertes et notifications.
- Sons de synthèse (Web Audio), coupables depuis le HUD ou la pause.
- Sauvegarde automatique dans `localStorage` à chaque transaction et à chaque départ ; « Reprendre la partie » restaure l’état à la station.

## Structure

```
index.html      interface (écran titre, HUD, station, pause)
style.css       mise en page et thèmes
js/config.js    constantes, minerais, améliorations
js/webgl.js     moteur WebGL : shaders, programmes, meshes, dessin
js/audio.js     effets sonores Web Audio
js/game.js      logique, économie, interface, boucle de jeu
```

Aucune étape de compilation n’est nécessaire.
