#!/usr/bin/env bash
# Installe ou met à jour Stork Wars derrière un Caddy système qui sert déjà d'autres sites.
# À lancer en root sur le serveur : install.sh COMMIT
# COMMIT désigne une version du site construit (branche « site » du dépôt).
set -euo pipefail

COMMIT=${1:?Usage : install.sh COMMIT}
DOMAIN=${DOMAIN:-storkwars.duckdns.org}
SOURCE=${SOURCE:-https://codeload.github.com/retardAFK/stork-wars/tar.gz/$COMMIT}
BASE=/var/www/storkwars
SITE=/etc/caddy/sites/storkwars.caddy
CONFIG=/etc/caddy/Caddyfile

stop() { echo "ARRÊT : $*" >&2; exit 1; }
# Validation en tant qu'utilisateur caddy : en root, elle pourrait créer des journaux que le service ne peut plus ouvrir
as_caddy() { runuser -u caddy -- env HOME=/var/lib/caddy "$@"; }
domains() { grep -oE '"host":\[[^]]*\]' | grep -oE '"[^"]+\.[^"]+"' | tr -d '"' | sort -u; }
code() { curl -s -o /dev/null -m 15 -w '%{http_code}' "https://$1/" || true; }

[ "$(id -u)" = 0 ] || stop "à lancer en root"
grep -qE '^import (/etc/caddy/)?sites/\*\.caddy' "$CONFIG" || stop "$CONFIG ne charge pas sites/*.caddy"
getent ahostsv4 "$DOMAIN" >/dev/null || stop "$DOMAIN ne pointe vers aucune adresse. Crée-le d'abord sur duckdns.org"

running=$(curl -fsS http://localhost:2019/config/ | domains)
[ -n "$running" ] || stop "impossible de lire les sites actifs"
declare -A before
for d in $running; do before[$d]=$(code "$d"); echo "avant : $d ${before[$d]}"; done

# Fichiers du jeu
release=$BASE/releases/$COMMIT
mkdir -p "$BASE/releases"
tmp=$(mktemp -d "$BASE/releases/.tmp.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
curl -fsSL "$SOURCE" | tar xz --no-same-owner --strip-components=1 -C "$tmp"
[ -f "$tmp/index.html" ] || stop "index.html absent de l'archive"
chmod -R u=rwX,go=rX "$tmp"
if [ ! -d "$release" ]; then mv "$tmp" "$release"; fi
previous=$(readlink "$BASE/current" || true)
ln -sfn "$release" "$BASE/current"

# Configuration du site
old=$(mktemp)
had=0
if [ -f "$SITE" ]; then cp "$SITE" "$old"; had=1; fi
rollback() {
  if [ $had = 1 ]; then cat "$old" > "$SITE"; else rm -f "$SITE"; fi
  if [ -n "$previous" ]; then ln -sfn "$previous" "$BASE/current"; else rm -f "$BASE/current"; fi
}
cat > "$SITE" <<EOF
$DOMAIN {
	# serveur de jeu en ligne, installé par game-server.sh
	handle_path /jeu/* {
		reverse_proxy 127.0.0.1:2567
	}
	root * $BASE/current
	encode zstd gzip
	@assets path /assets/*
	@pages not path /assets/*
	header @assets Cache-Control "public, max-age=31536000, immutable"
	header @pages Cache-Control "no-cache"
	file_server
}
EOF
chmod 644 "$SITE"

as_caddy caddy validate --config "$CONFIG" >/tmp/storkwars-caddy.log 2>&1 || { rollback; tail -5 /tmp/storkwars-caddy.log; stop "configuration refusée, rien n'a été rechargé"; }
next=$(as_caddy caddy adapt --config "$CONFIG" 2>/dev/null | domains)
for d in $running; do
  grep -qxF "$d" <<<"$next" || { rollback; stop "$d disparaîtrait de la configuration, rien n'a été rechargé"; }
done

systemctl reload caddy || { rollback; systemctl reload caddy || true; stop "rechargement refusé, ancienne configuration remise"; }

# Contrôle : les autres sites répondent comme avant
sleep 2
for d in $running; do
  after=$(code "$d")
  echo "après : $d $after"
  if [ "$after" != "${before[$d]}" ]; then rollback; systemctl reload caddy || true; stop "$d répondait ${before[$d]} et répond $after, ancienne configuration remise"; fi
done
for _ in $(seq 20); do
  [ "$(code "$DOMAIN")" = 200 ] && { echo "OK : https://$DOMAIN/ est en ligne"; exit 0; }
  sleep 3
done
echo "Installé, les autres sites vont bien, mais https://$DOMAIN/ ne répond pas encore (certificat HTTPS en attente ?)"
exit 2
