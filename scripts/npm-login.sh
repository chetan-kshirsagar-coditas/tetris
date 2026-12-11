set -eu
# Adds an auth token for the private Sunset registry to ~/.npmrc. Never put a token in this file: read it from the env.
# NPM_THERIXAI_TOKEN: an existing registry token (for example from your own ~/.npmrc).
# NPM_THERIXAI_PASSWORD: the password of the read-only ci-reader account, exchanged for a token here.
if [ -n "${NPM_THERIXAI_TOKEN:-}" ]; then
  TOKEN="$NPM_THERIXAI_TOKEN"
elif [ -n "${NPM_THERIXAI_PASSWORD:-}" ]; then
  BODY=$(node -e 'process.stdout.write(JSON.stringify({name:"ci-reader",password:process.env.NPM_THERIXAI_PASSWORD}))')
  TOKEN=$(curl -fsS -X PUT -H 'content-type: application/json' -d "$BODY" https://npm.therixai.com/-/user/org.couchdb.user:ci-reader | node -e 'process.stdout.write(JSON.parse(require("fs").readFileSync(0,"utf8")).token)')
else
  echo "npm-login: set NPM_THERIXAI_TOKEN or NPM_THERIXAI_PASSWORD to install @coditas-ai packages" >&2
  exit 1
fi
echo "//npm.therixai.com/:_authToken=$TOKEN" >> "$HOME/.npmrc"
