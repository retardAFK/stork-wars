# Stork Wars

Combat en oiseaux mécaniques au-dessus de l'Eurométropole de Strasbourg, dans le navigateur.
Le cahier des charges est dans [`docs/V1.md`](docs/V1.md).

## Jouer en local

Il faut Node 22.12 ou plus récent.

```
npm install
npm run dev
```

`npm run build` vérifie les types puis génère le site dans `client/dist`.

## Organisation

| Dossier | Contenu |
|---|---|
| `client/src/engine` | scène, ville en 3D, repère géographique, hauteurs du terrain |
| `client/src/birds` | fabrique et animation des oiseaux |
| `client/src/effects` | particules, sons |
| `client/src/game` | état de la partie, vol, tirs, ennemis, commandes |
| `client/src/ui` | menu, viseur, radar, compteurs |
| `client/src/config.ts` | adresses du photomaillage et du plan IGN |
| `shared/src` | caractéristiques des oiseaux et ennemis, zones, vagues (servira aussi au serveur) |
| `prototype` | le jeu d'origine en un seul fichier, gardé comme référence |

## Mettre en ligne

Sur un serveur avec Docker, dont les ports 80 et 443 sont libres et vers lequel pointe le domaine :

```bash
git clone https://github.com/retardAFK/stork-wars.git
cd stork-wars
cp .env.example .env      # puis y écrire le vrai domaine
docker compose up -d --build
```

Caddy s'occupe du HTTPS. Mise à jour : `git pull && docker compose up -d --build`.
