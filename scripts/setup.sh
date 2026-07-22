#!/usr/bin/env bash
# One-time local dev setup: env file, TS workspace install, Python venv.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ ! -f .env ]; then
  cp .env.example .env
  echo "Created .env from .env.example — edit it before running docker compose."
fi

echo "Installing TypeScript workspace dependencies..."
npm install

echo "Building @datavault/shared (every TS package depends on it)..."
npm run build --workspace=packages/shared

echo "Setting up exchange-service Python virtualenv..."
python3 -m venv packages/exchange-service/.venv
packages/exchange-service/.venv/bin/pip install --upgrade pip
packages/exchange-service/.venv/bin/pip install -r packages/exchange-service/requirements.txt

echo ""
echo "Setup complete."
echo ""
echo "NOTE: packages/astra-auction will not build until astra-core is"
echo "available — see packages/astra-auction/README.md 'Getting astra-core'."
echo ""
echo "Next steps:"
echo "  docker compose up css pod-service exchange-service api-gateway redis postgres insurer-dashboard"
echo "  ./scripts/seed-insurers.sh"
echo "  python3 scripts/run-demo-auction.py"
