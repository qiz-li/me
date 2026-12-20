#!/bin/sh
# Deploys lambda/api to the thenathan-li-api function. The site itself deploys
# through Amplify on push; this function changes rarely and deploys by hand.
#
#   scripts/deploy-api.sh
#
# Needs an SSO login (aws sso login --sso-session li24).
set -eu

cd "$(dirname "$0")/../lambda/api"
zip="$(mktemp -d)/api.zip"
zip -q -X "$zip" index.mjs

aws lambda update-function-code \
  --profile portfolio-deploy --region us-east-1 \
  --function-name thenathan-li-api \
  --zip-file "fileb://$zip" \
  --query '[FunctionName,LastModified,CodeSha256]' --output text

rm -f "$zip"
