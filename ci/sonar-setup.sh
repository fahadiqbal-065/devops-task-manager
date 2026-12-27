#!/usr/bin/env bash
# Waits for a fresh SonarQube server, sets the admin password and prints an analysis token.
# Usage: SONAR_HOST_URL=http://localhost:9000 bash ci/sonar-setup.sh
# Only the token is printed on stdout, so it can be captured: TOKEN=$(bash ci/sonar-setup.sh)
set -euo pipefail
HOST="${SONAR_HOST_URL:-http://localhost:9000}"
NEW_PASS="${SONAR_ADMIN_PASSWORD:-DevOps-Project-2026!}"

echo "Waiting for SonarQube at $HOST ..." >&2
for i in $(seq 1 90); do
  status=$(curl -s "$HOST/api/system/status" | sed -n 's/.*"status":"\([A-Z_]*\)".*/\1/p' || true)
  [ "$status" = "UP" ] && break
  sleep 5
done
[ "${status:-}" = "UP" ] || { echo "SonarQube did not start" >&2; exit 1; }
echo "SonarQube is UP" >&2

# A new server still uses admin/admin: change it once (ignored if already changed)
curl -s -o /dev/null -u admin:admin -X POST "$HOST/api/users/change_password" \
  --data-urlencode "login=admin" --data-urlencode "previousPassword=admin" \
  --data-urlencode "password=$NEW_PASS" || true

TOKEN=$(curl -s -u "admin:$NEW_PASS" -X POST "$HOST/api/user_tokens/generate" \
  --data-urlencode "name=ci-$(date +%s)-$RANDOM" | sed -n 's/.*"token":"\([^"]*\)".*/\1/p')
[ -n "$TOKEN" ] || { echo "Could not create a SonarQube token" >&2; exit 1; }
echo "$TOKEN"
