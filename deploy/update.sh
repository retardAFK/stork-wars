#!/usr/bin/env bash
# Récupère la dernière version du site (branche « site ») si elle a changé. Lancé par storkwars-update.timer.
set -euo pipefail
umask 022

BASE=${BASE:-/var/www/storkwars}
VERSION_URL=${VERSION_URL:-https://raw.githubusercontent.com/retardAFK/stork-wars/site/version.txt}
ARCHIVE_URL=${ARCHIVE_URL:-https://codeload.github.com/retardAFK/stork-wars/tar.gz/refs/heads/site}

version=$(curl -fsS -m 20 "$VERSION_URL")
[[ $version =~ ^[0-9a-f]{40}$ ]] || { echo "Version illisible" >&2; exit 1; }
[ "$(readlink "$BASE/current")" = "$BASE/releases/$version" ] && exit 0

tmp=$(mktemp -d "$BASE/releases/.tmp.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
curl -fsS -m 120 "$ARCHIVE_URL" | tar xz --no-same-owner --strip-components=1 -C "$tmp"
# L'archive et le numéro de version peuvent se croiser pendant une publication : on réessaie au passage suivant
[ "$(cat "$tmp/version.txt")" = "$version" ] || { echo "Publication en cours, nouvel essai plus tard"; exit 0; }
[ -f "$tmp/index.html" ] || { echo "index.html absent" >&2; exit 1; }
chmod -R u=rwX,go=rX "$tmp"

release=$BASE/releases/$version
[ -d "$release" ] || mv "$tmp" "$release"
touch "$release"
ln -sfn "$release" "$BASE/current.new"
mv -T "$BASE/current.new" "$BASE/current"
echo "Version $version en ligne"

# Garder les cinq versions les plus récentes
ls -1dt "$BASE"/releases/*/ | tail -n +6 | xargs -r rm -rf --
