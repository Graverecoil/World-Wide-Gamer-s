#!/usr/bin/env bash
# This VPS script is not the go-live path. The forum now runs on Netlify
# and stores members in Supabase. See .env.example and supabase/schema.sql.
# Prepare a Fasthosts VPS (Ubuntu) and start the forum.
# Run on the server, from this repository:
#   sudo bash deploy/vps-setup.sh your-domain.example you@your-domain.example
set -euo pipefail

if [[ "$(uname -s)" != "Linux" ]]; then
  echo "Run this on the Fasthosts VPS after you choose Ubuntu."
  exit 1
fi
if [[ "${EUID}" -ne 0 ]]; then
  echo "Run it with sudo so it can install Postgres, nginx, and the service."
  exit 1
fi
if [[ ! -f /etc/debian_version ]]; then
  echo "Reinstall this VPS with Ubuntu 24.04 in the Fasthosts panel, then run the script again."
  exit 1
fi

DOMAIN="${1:-}"
EMAIL="${2:-}"
if [[ -n "$DOMAIN" && ! "$DOMAIN" =~ ^[A-Za-z0-9.-]+$ ]]; then
  echo "The domain should look like forum.example.com"
  exit 1
fi
if [[ -n "$EMAIL" && ! "$EMAIL" =~ ^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$ ]]; then
  echo "The email address does not look valid."
  exit 1
fi

SOURCE="$(cd "$(dirname "$0")/.." && pwd)"
TARGET=/var/www/wwg
export DEBIAN_FRONTEND=noninteractive

echo "Installing packages..."
apt-get update
apt-get install -y ca-certificates curl gnupg nginx postgresql postgresql-contrib certbot python3-certbot-nginx rsync ufw

if ! swapon --show | grep -q .; then
  echo "Adding 2GB of swap so the build can finish on a 2GB VPS..."
  fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

if ! command -v node >/dev/null 2>&1 || [[ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]]; then
  echo "Installing Node.js 22..."
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

systemctl enable --now postgresql
systemctl enable --now nginx

LISTEN="$(sudo -u postgres psql -tAc 'SHOW listen_addresses' | tr -d '[:space:]')"
case "$LISTEN" in
  localhost|127.0.0.1|localhost,127.0.0.1|127.0.0.1,localhost) ;;
  *)
    echo "Postgres is listening on ${LISTEN}. It has to stay on localhost before this site goes live."
    exit 1
    ;;
esac

if ! id wwg >/dev/null 2>&1; then
  useradd --system --home "$TARGET" --shell /usr/sbin/nologin wwg
fi
mkdir -p "$TARGET"

if [[ "$SOURCE" != "$TARGET" ]]; then
  echo "Copying the site to ${TARGET}..."
  rsync -a --delete \
    --exclude node_modules \
    --exclude .next \
    --exclude data \
    --exclude .env \
    --exclude .git \
    "$SOURCE/" "$TARGET/"
fi

if [[ ! -f "$TARGET/.env" ]]; then
  PASS="$(openssl rand -hex 24)"
  sudo -u postgres psql -v ON_ERROR_STOP=1 <<SQL
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'wwg') THEN
    CREATE ROLE wwg LOGIN PASSWORD '${PASS}';
  ELSE
    ALTER ROLE wwg WITH LOGIN PASSWORD '${PASS}';
  END IF;
END
\$\$;
SQL
  if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='wwg'" | grep -q 1; then
    sudo -u postgres createdb -O wwg wwg
  fi
  cat > "$TARGET/.env" <<EOF
DATABASE_URL=postgresql://wwg:${PASS}@127.0.0.1:5432/wwg
EOF
  echo "Wrote a new database password to ${TARGET}/.env"
else
  echo "Keeping the existing ${TARGET}/.env"
  if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='wwg'" | grep -q 1; then
    echo "The .env file exists, but the Postgres role wwg does not. Fix that before starting."
    exit 1
  fi
  if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='wwg'" | grep -q 1; then
    sudo -u postgres createdb -O wwg wwg
  fi
fi
if [[ -n "$DOMAIN" && ! "$DOMAIN" =~ ^[0-9.]+$ ]] && ! grep -q '^WWG_ORIGIN=' "$TARGET/.env"; then
  echo "WWG_ORIGIN=https://${DOMAIN}" >> "$TARGET/.env"
fi
NEW_SETUP_KEY=""
if ! grep -q '^WWG_SETUP_KEY=' "$TARGET/.env"; then
  NEW_SETUP_KEY="$(openssl rand -hex 24)"
  echo "WWG_SETUP_KEY=${NEW_SETUP_KEY}" >> "$TARGET/.env"
fi
chown wwg:wwg "$TARGET/.env"
chmod 600 "$TARGET/.env"
rm -rf "$TARGET/data"

echo "Building the forum..."
chown -R wwg:wwg "$TARGET"
sudo -u wwg env HOME="$TARGET" npm ci --include=dev --prefix "$TARGET"
sudo -u wwg env HOME="$TARGET" NODE_OPTIONS=--max-old-space-size=1536 npm run build --prefix "$TARGET"
rm -rf "$TARGET/.next/standalone/public" "$TARGET/.next/standalone/.next/static"
cp -a "$TARGET/public" "$TARGET/.next/standalone/public"
mkdir -p "$TARGET/.next/standalone/.next"
cp -a "$TARGET/.next/static" "$TARGET/.next/standalone/.next/static"
chown -R wwg:wwg "$TARGET"

cp "$TARGET/deploy/wwg.service" /etc/systemd/system/wwg.service
systemctl daemon-reload
systemctl enable wwg
systemctl restart wwg

SERVER_NAME="${DOMAIN:-_}"
sed "s/DOMAIN_NAME/${SERVER_NAME}/" "$TARGET/deploy/nginx-wwg.conf" > /etc/nginx/sites-available/wwg
rm -f /etc/nginx/sites-enabled/default
ln -sfn /etc/nginx/sites-available/wwg /etc/nginx/sites-enabled/wwg
nginx -t
systemctl reload nginx

if [[ -n "${SSH_CONNECTION:-}" ]]; then
  SSH_PORT="${SSH_CONNECTION##* }"
  if [[ "$SSH_PORT" =~ ^[0-9]+$ ]]; then
    ufw allow "${SSH_PORT}/tcp"
  fi
fi
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

if [[ -z "$DOMAIN" || "$DOMAIN" =~ ^[0-9.]+$ ]]; then
  systemctl --no-pager --full status wwg || true
  echo
  echo "The forum is running, but login will not stick until the site is on HTTPS."
  echo "Point a domain at this server, then run:"
  echo "  sudo bash deploy/vps-setup.sh your-domain.example you@your-domain.example"
  if [[ -n "${NEW_SETUP_KEY}" ]]; then
    echo "Site creator setup key: ${NEW_SETUP_KEY}"
    echo "Enter it on the setup page. It is stored in ${TARGET}/.env."
  fi
  exit 0
fi

CERT_ARGS=(--nginx -d "$DOMAIN" --non-interactive --agree-tos --redirect)
if [[ -n "$EMAIL" ]]; then
  CERT_ARGS+=(--email "$EMAIL")
else
  CERT_ARGS+=(--register-unsafely-without-email)
fi
if ! certbot "${CERT_ARGS[@]}"; then
  echo
  echo "The certificate was not issued. Check that ${DOMAIN} points at this server, open ports 80 and 443 in the Fasthosts firewall, then run this script again."
  exit 1
fi

systemctl --no-pager --full status wwg
echo
echo "Open https://${DOMAIN}/setup and create the Site Creator account."
if [[ -n "${NEW_SETUP_KEY}" ]]; then
  echo "Site creator setup key: ${NEW_SETUP_KEY}"
  echo "Enter it on the setup page. It is stored in ${TARGET}/.env."
else
  echo "The setup key is already in ${TARGET}/.env as WWG_SETUP_KEY."
fi
echo "Do not copy a data folder onto this server. The live forum starts empty."
echo "Password reset email stays off until RESEND_API_KEY and MAIL_FROM are added to ${TARGET}/.env"
echo "After editing .env, run: sudo systemctl restart wwg"
