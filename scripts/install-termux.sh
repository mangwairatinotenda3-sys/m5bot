#!/data/data/com.termux/files/usr/bin/bash
# M5 Bot - one-command setup for Termux.
# Usage:  bash scripts/install-termux.sh [--media]
#   --media  also installs ffmpeg and libwebp (needed later for stickers/audio)

set -euo pipefail

if [ -z "${TERMUX_VERSION:-}" ]; then
  echo "This script is meant for Termux on Android."
  exit 1
fi

cd "$(dirname "$0")/.."
PROJECT_DIR="$(pwd)"

echo "==> Updating Termux packages"
pkg update -y
pkg upgrade -y -o Dpkg::Options::="--force-confold"

echo "==> Installing Node.js and git"
pkg install -y nodejs-lts git

if [ "${1:-}" = "--media" ]; then
  echo "==> Installing media tools"
  pkg install -y ffmpeg libwebp
fi

if ! node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)'; then
  echo "Node $(node -v) is too old. M5 Bot needs Node 22.13 or newer."
  exit 1
fi

echo "==> Installing bot dependencies (this can take a few minutes)"
npm install --omit=dev --no-audit --no-fund

echo "==> Installing pm2 (keeps the bot running)"
npm install -g pm2 --no-audit --no-fund

echo "==> Preparing .env"
[ -f .env ] || cp .env.example .env

if ! grep -q '^SESSION_SECRET=.\+' .env; then
  SECRET="$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"
  sed -i "s|^SESSION_SECRET=.*|SESSION_SECRET=${SECRET}|" .env
  echo "    Generated a new SESSION_SECRET. Back up your .env file."
fi

if [ -t 0 ] && ! grep -q '^OWNER_NUMBER=.\+' .env; then
  read -r -p "Your WhatsApp number with country code, digits only (e.g. 263770000000): " OWNER
  OWNER="${OWNER//[^0-9]/}"
  if [ -n "$OWNER" ]; then
    sed -i "s|^OWNER_NUMBER=.*|OWNER_NUMBER=${OWNER}|" .env
  fi
fi

echo "==> Setting up auto-start (needs the Termux:Boot app)"
mkdir -p "$HOME/.termux/boot"
cat > "$HOME/.termux/boot/m5bot.sh" <<EOF
#!/data/data/com.termux/files/usr/bin/sh
termux-wake-lock
cd "$PROJECT_DIR"
pm2 resurrect
EOF
chmod +x "$HOME/.termux/boot/m5bot.sh"

termux-wake-lock || true

cat <<'DONE'

All set. Next steps:

  1) Link your own WhatsApp number:
       npm run pair

  2) Start the bot and keep it running:
       pm2 start ecosystem.config.cjs
       pm2 save

  3) Watch the logs:
       pm2 logs m5bot

Keep it alive on your phone:
  - Android Settings > Apps > Termux > Battery > Unrestricted
  - Install the Termux:Boot app and open it once
DONE
