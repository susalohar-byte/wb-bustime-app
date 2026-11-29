#!/usr/bin/env bash
# Builds the public website (Expo web) and the admin panel into backend/public/
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf public
echo "› Building website (app for the browser)…"
(cd ../app && EXPO_PUBLIC_API_URL=same-origin npx expo export --platform web --output-dir ../backend/public)
echo "› Building admin panel…"
(cd ../admin && npm run build)
mkdir -p public/admin
cp -r ../admin/dist/. public/admin/
echo "✓ Site built in backend/public"
