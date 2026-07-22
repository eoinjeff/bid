#!/usr/bin/env bash
# Bootstraps the AWS account/region for CDK deployment and does a first
# synth to catch configuration errors before anyone attempts a real deploy.
set -euo pipefail

cd "$(dirname "$0")/../cdk"

if [ -z "${JWT_SECRET:-}" ]; then
  echo "JWT_SECRET must be set in the environment (matches pod-service's JWT_SECRET)." >&2
  exit 1
fi

echo "Installing CDK app dependencies..."
npm install

echo "Bootstrapping CDK (creates the CDKToolkit stack for asset staging)..."
npx cdk bootstrap

echo "Synthesizing the DataVault stack..."
npx cdk synth

echo "Done. Review the synthesized template, then run 'npm run deploy' from infrastructure/aws/cdk."
