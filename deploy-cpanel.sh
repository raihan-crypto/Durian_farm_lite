#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
API_SOURCE="$REPO_ROOT/durian-farm-api"
WEB_DIST="$REPO_ROOT/durian-farm-web/dist"
API_APP="/home/durp9561/durian-farm-api"
API_PUBLIC="/home/durp9561/public_html/api"
WEB_ROOT="/home/durp9561/public_html"

if [[ ! -f "$API_APP/.env" || ! -d "$API_APP/vendor" ]]; then
  echo "Deployment stopped: production .env or Composer vendor directory is missing." >&2
  exit 1
fi

if [[ ! -f "$API_APP/composer.phar" || ! -f "$WEB_DIST/index.html" ]]; then
  echo "Deployment stopped: Composer PHAR or built frontend is missing." >&2
  exit 1
fi

mkdir -p "$API_APP" "$API_PUBLIC" "$WEB_ROOT"

# Update Laravel source while keeping production secrets, dependencies, uploads,
# generated runtime cache, and the custom public entry point intact.
tar -C "$API_SOURCE" \
  --exclude='./.env*' \
  --exclude='./vendor' \
  --exclude='./storage' \
  --exclude='./bootstrap/cache' \
  --exclude='./public/index.php' \
  --exclude='./public/.htaccess' \
  --exclude='./public/storage' \
  --exclude='./node_modules' \
  --exclude='./.git' \
  --exclude='./.DS_Store' \
  -cf - . | tar -C "$API_APP" -xf -

cd "$API_APP"
php composer.phar install --no-dev --optimize-autoloader --no-interaction --no-scripts
php artisan package:discover --ansi
php artisan filament:upgrade
php artisan migrate --force
php artisan config:cache

# Publish Laravel/Filament public assets without replacing the API entry point
# or its storage symlink in the subdomain document root.
for asset_dir in build css js fonts; do
  if [[ -d "$API_APP/public/$asset_dir" ]]; then
    cp -R "$API_APP/public/$asset_dir" "$API_PUBLIC/"
  fi
done
for asset_file in favicon.ico robots.txt; do
  if [[ -f "$API_APP/public/$asset_file" ]]; then
    cp -f "$API_APP/public/$asset_file" "$API_PUBLIC/"
  fi
done

# Copy hashed frontend assets first and switch the SPA entry point last.
if [[ -d "$WEB_DIST/assets" ]]; then
  cp -R "$WEB_DIST/assets" "$WEB_ROOT/"
fi
cp -f "$WEB_DIST/index.html" "$WEB_ROOT/index.html"

echo "Deployment completed successfully."
