# Stork Wars

Combat en oiseaux mécaniques au-dessus de l'Eurométropole de Strasbourg, dans le navigateur.
Le cahier des charges est dans [`docs/V1.md`](docs/V1.md).

## Jouer en local

Il faut Node 22.12 ou plus récent.

```
npm install
npm run dev
```

`npm test` vérifie les règles partagées (turbo, figures, communes), les bots et la qualité automatique. `node tools/duels.mjs` fait jouer des parties bots contre bots au-dessus de la vraie ville, pour l'équilibrage.

`npm run build` vérifie les types puis génère le site dans `client/dist`.

## Organisation

| Dossier | Contenu |
|---|---|
| `client/src/engine` | scène, ville en 3D, repère géographique, hauteurs du terrain ; ambiances dans `mood.ts`, ombre de l'oiseau dans `shadow.ts`, halo dans `post.ts`, qualité automatique dans `pace.ts` |
| `client/src/birds` | oiseaux : chargement des modèles, matière « bande dessinée » (`toon.ts`), animation. Les `.glb` sont dans `client/public/birds` |
| `client/src/effects` | particules, onomatopées (`comic.ts`), traînées, sons |
| `client/src/game` | partie en cours, commandes, dessin des ennemis et des tirs ; `events.ts` donne les effets et les sons de ce que le combat annonce |
| `client/src/ui` | accueil, viseur, radar, compteurs ; les modes de jeu proposés sont dans `modes.ts`, la carte dans `map.ts` et son fond vectoriel dans `basemap.ts` |
| `client/src/config.ts` | adresses du photomaillage et du plan IGN |
| `shared/src` | règles sans affichage, qui serviront aussi au serveur : vol, armes et pouvoirs (`world.ts`), intelligence des bots et niveaux (`brain.ts`), parties simulées (`duel.ts`), hauteurs (`terrain.ts`), oiseaux et ennemis, vagues, zones, communes et lieux |
| `tools` | `bake-heights.mjs` relève les hauteurs de la ville autour des zones de combat, à refaire si une zone change ; `duels.mjs` équilibre les bots ; `communes.mjs` régénère les contours des communes depuis l'API Géo ; `birds` fabrique les six oiseaux avec Blender (`python tools/birds/build.py cigogne`) |
| `prototype` | le jeu d'origine en un seul fichier, gardé comme référence |

## Mettre en ligne

### Sur un serveur où Caddy sert déjà d'autres sites

`deploy/install.sh` installe le jeu dans `/var/www/storkwars` et ajoute `/etc/caddy/sites/storkwars.caddy`. Il valide la configuration, vérifie qu'aucun site actif n'en disparaît, recharge Caddy, puis remet l'ancienne configuration si un autre site ne répond plus comme avant. Le site construit est dans la branche `site`.

```bash
sudo bash deploy/install.sh COMMIT_DE_LA_BRANCHE_SITE
```

Pour les mises à jour automatiques, lancer ensuite une seule fois `sudo bash deploy/auto-update.sh COMMIT_DE_MAIN`. À chaque fusion dans `main`, GitHub Actions construit le site dans la branche `site`, et le serveur récupère la nouvelle version en quelques minutes (journal : `journalctl -u storkwars-update`).

### Sur un serveur vide, avec Docker

Les ports 80 et 443 doivent être libres et le domaine pointer vers le serveur.

```bash
git clone https://github.com/retardAFK/stork-wars.git
cd stork-wars
cp .env.example .env      # puis y écrire le vrai domaine
docker compose up -d --build
```

Caddy s'occupe du HTTPS. Mise à jour : `git pull && docker compose up -d --build`.
