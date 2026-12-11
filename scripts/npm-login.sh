set -eu
: "${NPM_THERIXAI_PASSWORD:?NPM_THERIXAI_PASSWORD is not set}"
BODY=$(node -e 'process.stdout.write(JSON.stringify({name:"ci-reader",password:process.env.NPM_THERIXAI_PASSWORD}))')
TOKEN=$(curl -fsS -X PUT -H 'content-type: application/json' -d "$BODY" https://npm.therixai.com/-/user/org.couchdb.user:ci-reader | node -e 'process.stdout.write(JSON.parse(require("fs").readFileSync(0,"utf8")).token)')
echo "//npm.therixai.com/:_authToken=$TOKEN" >> "$HOME/.npmrc"
