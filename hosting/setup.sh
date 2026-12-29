#!/usr/bin/env bash
# Makes a new Ubuntu 24.04 server ready for Ceramic Studio and starts it. Run once, as root, from the unpacked package:
#   bash hosting/setup.sh tile.example.com
# When it stops half way, mend what it says and run it again. The name has to point at this server already: the certificate is only given then. docs/HOSTING.md has every step before and after this one.
set -euo pipefail
SITE="${1:-}"; HERE="$(cd "$(dirname "$0")/.." && pwd)"
stop() { echo "$*" >&2; exit 1; }
[[ "$SITE" =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$ ]] || stop "Give the web address without https://, such as: bash hosting/setup.sh tile.example.com"
[[ $EUID -eq 0 ]] || stop "Run this as root."
. /etc/os-release; [[ "$ID" == ubuntu && "$VERSION_ID" == 24.04 ]] || stop "This is made for Ubuntu 24.04, and here is $PRETTY_NAME."
[[ "$(dpkg --print-architecture)" == amd64 ]] || stop "Chrome for Linux needs an Intel or AMD server (amd64)."
[[ ! -e /opt/ceramic/set-up ]] || stop "Ceramic Studio is set up here already. For a newer version use hosting/update.sh."

export DEBIAN_FRONTEND=noninteractive
echo "1 of 5  Programs it needs"
apt-get update -q
apt-get install -qy ca-certificates curl gnupg ufw unattended-upgrades python3-venv
install -d -m 755 /etc/apt/keyrings
key() { curl -fsSL "$1" | gpg --dearmor --yes -o "/etc/apt/keyrings/$2.gpg"; chmod 644 "/etc/apt/keyrings/$2.gpg"; }
key https://deb.nodesource.com/gpgkey/nodesource.gpg.key nodesource
key https://dl.google.com/linux/linux_signing_key.pub google
key https://dl.cloudsmith.io/public/caddy/stable/gpg.key caddy
echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_24.x nodistro main" > /etc/apt/sources.list.d/nodesource.list
echo "deb [arch=amd64 signed-by=/etc/apt/keyrings/google.gpg] https://dl.google.com/linux/chrome/deb/ stable main" > /etc/apt/sources.list.d/google-chrome.list
echo "deb [signed-by=/etc/apt/keyrings/caddy.gpg] https://dl.cloudsmith.io/public/caddy/stable/deb/debian any-version main" > /etc/apt/sources.list.d/caddy.list
# Chrome would name its own source a second time, and apt refuses two that differ.
printf 'repo_add_once="false"\nrepo_reenable_on_distupgrade="false"\n' > /etc/default/google-chrome
apt-get update -q
apt-get install -qy nodejs google-chrome-stable caddy fonts-liberation fonts-dejavu-core

echo "2 of 5  Memory to spare, and updates by themselves"
if ! swapon --show | grep -q .; then fallocate -l 2G /swapfile; chmod 600 /swapfile; mkswap /swapfile >/dev/null; swapon /swapfile; echo "/swapfile none swap sw 0 0" >> /etc/fstab; fi
cat > /etc/apt/apt.conf.d/52ceramic <<'CONF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
Unattended-Upgrade::Origins-Pattern { "site=deb.nodesource.com"; "site=dl.google.com"; "site=dl.cloudsmith.io"; };
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "09:00";
CONF

echo "3 of 5  Its own user, folders and settings"
id ceramic >/dev/null 2>&1 || useradd --system --home-dir /var/lib/ceramic --shell /usr/sbin/nologin ceramic
install -d -m 700 -o ceramic -g ceramic /var/lib/ceramic /var/lib/ceramic/jobs /var/lib/ceramic/copies
install -d -m 755 /opt/ceramic /opt/ceramic/releases
install -d -m 700 /var/backups/ceramic
printf 'TILE_SITE=https://%s\nTILE_PORT=8317\nTILE_JOBS=/var/lib/ceramic/jobs\nTILE_COPIES=/var/lib/ceramic/copies\n' "$SITE" > /etc/ceramic.env
cp "$HERE/hosting/ceramic.service" /etc/systemd/system/ceramic.service
sed "s/^SITE /$SITE /" "$HERE/hosting/Caddyfile" > /etc/caddy/Caddyfile
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null
systemctl daemon-reload; systemctl enable -q ceramic caddy

echo "4 of 5  Only the web and your own way in are open"
ufw allow OpenSSH >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443 >/dev/null; ufw --force enable >/dev/null

echo "5 of 5  Ceramic Studio itself"
bash "$HERE/hosting/update.sh" "$HERE"
systemctl restart caddy
touch /opt/ceramic/set-up
echo
bash /opt/ceramic/current/hosting/owner-code.sh
