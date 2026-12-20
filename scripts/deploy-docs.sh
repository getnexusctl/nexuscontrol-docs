#!/usr/bin/env bash
set -euo pipefail

DOCS_DIR="/opt/NexusControl_Documentations"
DIST_DIR="${DOCS_DIR}/.vitepress/dist"
WEB_ROOT="/var/www/docs.nexusctl.org/html"
SITE_HOST="docs.nexusctl.org"

echo "[1/4] Building VitePress documentation in ${DOCS_DIR}..."
cd "${DOCS_DIR}"
npm run docs:build

if [[ ! -f "${DIST_DIR}/index.html" ]]; then
  echo "ERROR: Build completed but ${DIST_DIR}/index.html is missing." >&2
  exit 1
fi

echo "[2/4] Syncing static bundle to ${WEB_ROOT}..."
mkdir -p "${WEB_ROOT}"
rsync -a --delete "${DIST_DIR}/" "${WEB_ROOT}/"

echo "[3/4] Applying safe read/traverse permissions..."
chmod 755 /var/www/docs.nexusctl.org
chmod -R a+rX "${WEB_ROOT}"

if command -v getenforce >/dev/null 2>&1 && [[ "$(getenforce)" == "Enforcing" ]]; then
  echo "    SELinux is Enforcing; restoring context on /var/www/docs.nexusctl.org..."
  restorecon -Rv /var/www/docs.nexusctl.org
fi

echo "[4/4] Verifying live HTTP/HTTPS response for ${SITE_HOST}..."
if curl -fsSI --max-time 10 "https://${SITE_HOST}/" | head -n 5; then
  echo "Deploy verified over HTTPS (https://${SITE_HOST}/)."
elif curl -fsSI --max-time 10 "http://${SITE_HOST}/" | head -n 5; then
  echo "Deploy verified over HTTP (http://${SITE_HOST}/; TLS not yet active)."
else
  echo "WARNING: Could not verify live response from ${SITE_HOST}." >&2
  exit 1
fi
