#!/usr/bin/env bash
# Active la mise à jour automatique du site, à lancer une fois en root après install.sh : auto-update.sh COMMIT
# Le service tourne sous un utilisateur sans droits, qui ne peut écrire que dans /var/www/storkwars.
set -euo pipefail
COMMIT=${1:?Usage : auto-update.sh COMMIT}
SOURCE=${SOURCE:-https://raw.githubusercontent.com/retardAFK/stork-wars/$COMMIT/deploy/update.sh}
BASE=/var/www/storkwars

[ "$(id -u)" = 0 ] || { echo "À lancer en root" >&2; exit 1; }
[ -L "$BASE/current" ] || { echo "Stork Wars n'est pas installé dans $BASE" >&2; exit 1; }

tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT
curl -fsSL "$SOURCE" -o "$tmp"
bash -n "$tmp"
install -m 755 "$tmp" /usr/local/bin/storkwars-update
id storkwars >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin storkwars
chown -hR storkwars:storkwars "$BASE"

cat > /etc/systemd/system/storkwars-update.service <<EOF
[Unit]
Description=Mise à jour de Stork Wars
Wants=network-online.target
After=network-online.target

[Service]
Type=oneshot
User=storkwars
ExecStart=/usr/local/bin/storkwars-update
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=$BASE
EOF
cat > /etc/systemd/system/storkwars-update.timer <<EOF
[Unit]
Description=Cherche une nouvelle version de Stork Wars toutes les 2 minutes

[Timer]
OnBootSec=1min
OnUnitInactiveSec=2min

[Install]
WantedBy=timers.target
EOF
systemctl daemon-reload
systemctl start storkwars-update.service
systemctl enable --now storkwars-update.timer
echo "OK : mise à jour automatique active, version $(basename "$(readlink "$BASE/current")")"
