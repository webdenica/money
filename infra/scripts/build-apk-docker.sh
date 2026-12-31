#!/usr/bin/env bash
set -euo pipefail

export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
ROOT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
FRONTEND_DIR="$ROOT_DIR/frontend"
OUT_DIR="$ROOT_DIR/dist-apk"

echo "1/4 Building web bundle..."
cd "$FRONTEND_DIR"
npm run build

if [ ! -d "$FRONTEND_DIR/android" ]; then
  echo "2/4 Generating Capacitor Android project..."
  npx cap add android
else
  echo "2/4 Syncing Capacitor Android project..."
  npx cap sync android
fi

echo "3/4 Building Android SDK Docker image (cached after first run)..."
docker build -f "$ROOT_DIR/infra/docker/Dockerfile.apk" -t moneyvault-apk-builder "$ROOT_DIR/infra/docker"

echo "4/4 Compiling APK inside Docker..."
docker run --rm \
  -v "$FRONTEND_DIR/android:/workspace/android" \
  moneyvault-apk-builder

mkdir -p "$OUT_DIR"
cp "$FRONTEND_DIR/android/app/build/outputs/apk/debug/app-debug.apk" "$OUT_DIR/MoneyVault.apk"
echo "Done! APK saved to: $OUT_DIR/MoneyVault.apk"
