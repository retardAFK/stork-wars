#!/usr/bin/env bash
# Installe le serveur de jeu en ligne à côté du site, à lancer une fois en root après install.sh et auto-update.sh.
# Il tourne sous un utilisateur sans droits, avec son propre Node, et n'écoute que sur la machine : Caddy l'expose sous /jeu.
# Ensuite il se met à jour tout seul avec le site : il attend la fin des parties, s'arrête, et systemd lance la nouvelle version.
set -euo pipefail

DOMAIN=${DOMAIN:-storkwars.duckdns.org}
BASE=/var/www/storkwars
SITE=/etc/caddy/sites/storkwars.caddy
CONFIG=/etc/caddy/Caddyfile
UNIT=/etc/systemd/system/storkwars-game.service
PORT=2567
NODE=v24.24.0
declare -A SUMS=([x64]=e18f625c59096773a08eabc889e41a9b44a265478ca3ad36441b66f8216dde17 [arm64]=1d72b6c0f94bed300f455af7a57c373b1b899cf6768c51176b336a200db5de31)

stop() { echo "ARRÊT : $*" >&2; exit 1; }
as_caddy() { runuser -u caddy -- env HOME=/var/lib/caddy "$@"; }
domains() { grep -oE '"host":\[[^]]*\]' | grep -oE '"[^"]+\.[^"]+"' | tr -d '"' | sort -u; }
code() { curl -s -o /dev/null -m 15 -w '%{http_code}' "https://$1/" || true; }

[ "$(id -u)" = 0 ] || stop "à lancer en root"
[ -f "$SITE" ] || stop "le site n'est pas installé ($SITE absent)"
for tool in curl tar xz sha256sum; do command -v $tool >/dev/null || stop "il manque la commande $tool"; done
[ -f "$BASE/current/server/server.mjs" ] || systemctl start storkwars-update.service || true
[ -f "$BASE/current/server/server.mjs" ] || stop "la version du site avec le serveur de jeu n'est pas encore arrivée, réessaie dans 5 minutes"
if ! systemctl is-active -q storkwars-game && (exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null; then stop "le port $PORT est déjà pris par un autre programme"; fi

# Node, dans un dossier à part : rien ne change pour les autres programmes du serveur
case $(uname -m) in x86_64) arch=x64 ;; aarch64) arch=arm64 ;; *) stop "processeur non prévu : $(uname -m)" ;; esac
node=/opt/storkwars/node-$NODE
if [ ! -x "$node/bin/node" ]; then
  tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
  curl -fsSL "https://nodejs.org/dist/$NODE/node-$NODE-linux-$arch.tar.xz" -o "$tmp/node.tar.xz"
  echo "${SUMS[$arch]}  $tmp/node.tar.xz" | sha256sum -c --quiet - || stop "téléchargement de Node abîmé"
  mkdir -p "$node"
  tar xJf "$tmp/node.tar.xz" --no-same-owner --strip-components=1 -C "$node"
  chmod 755 /opt/storkwars "$node"
fi

# Priorité basse et mémoire limitée : les autres sites passent d'abord
cat > "$UNIT" <<EOF
[Unit]
Description=Serveur de jeu de Stork Wars
After=network.target
StartLimitIntervalSec=0

[Service]
ExecStart=$node/bin/node $BASE/current/server/server.mjs
Environment=PORT=$PORT HOST=127.0.0.1
DynamicUser=yes
Restart=always
RestartSec=2
TimeoutStopSec=10
Nice=5
CPUWeight=50
MemoryMax=500M
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
PrivateDevices=true
ProtectKernelTunables=true
ProtectControlGroups=true
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX
CapabilityBoundingSet=

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable -q storkwars-game
systemctl restart storkwars-game
for i in $(seq 20); do
  curl -fsS -m 2 "http://127.0.0.1:$PORT/etat" >/dev/null 2>&1 && break
  [ "$i" = 20 ] && { journalctl -u storkwars-game -n 15 --no-pager || true; systemctl disable -q --now storkwars-game; stop "le serveur de jeu ne démarre pas, il a été arrêté"; }
  sleep 1
done
echo "serveur de jeu démarré"

# Caddy : on ajoute /jeu au site, sans toucher aux autres
if ! grep -q "handle_path /jeu/" "$SITE"; then
  running=$(curl -fsS http://localhost:2019/config/ | domains)
  [ -n "$running" ] || stop "impossible de lire les sites actifs"
  declare -A before
  for d in $running; do before[$d]=$(code "$d"); echo "avant : $d ${before[$d]}"; done
  old=$(mktemp); cp "$SITE" "$old"
  rollback() { cat "$old" > "$SITE"; }
  awk -v port="$PORT" '{ print } !done && /\{[[:space:]]*$/ { print "\thandle_path /jeu/* {\n\t\treverse_proxy 127.0.0.1:" port "\n\t}"; done = 1 }' "$old" > "$SITE"
  as_caddy caddy validate --config "$CONFIG" >/tmp/storkwars-caddy.log 2>&1 || { rollback; tail -5 /tmp/storkwars-caddy.log; stop "configuration refusée, rien n'a été rechargé"; }
  next=$(as_caddy caddy adapt --config "$CONFIG" 2>/dev/null | domains)
  for d in $running; do grep -qxF "$d" <<<"$next" || { rollback; stop "$d disparaîtrait de la configuration, rien n'a été rechargé"; }; done
  systemctl reload caddy || { rollback; systemctl reload caddy || true; stop "rechargement refusé, ancienne configuration remise"; }
  sleep 2
  for d in $running; do
    after=$(code "$d"); echo "après : $d $after"
    if [ "$after" != "${before[$d]}" ]; then rollback; systemctl reload caddy || true; stop "$d répondait ${before[$d]} et répond $after, ancienne configuration remise"; fi
  done
fi
for _ in $(seq 10); do
  if curl -fsS -m 10 "https://$DOMAIN/jeu/etat" 2>/dev/null | grep -q '"version"'; then echo "OK : le jeu en ligne est ouvert sur https://$DOMAIN/"; exit 0; fi
  sleep 2
done
stop "le serveur de jeu tourne, mais https://$DOMAIN/jeu/etat ne répond pas"
