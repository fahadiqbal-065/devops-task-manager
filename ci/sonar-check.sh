#!/usr/bin/env bash
# Fails the build if the SonarQube quality gate failed or there are open BLOCKER/CRITICAL issues.
# Usage: SONAR_HOST_URL=... SONAR_TOKEN=... bash ci/sonar-check.sh
set -uo pipefail
HOST="${SONAR_HOST_URL:-http://localhost:9000}"
KEY="${SONAR_PROJECT_KEY:-devops-task-manager}"
AUTH=(-u "${SONAR_TOKEN}:")

num() { sed -n 's/.*"total":\([0-9]*\).*/\1/p' | head -1; }

GATE=$(curl -s "${AUTH[@]}" "$HOST/api/qualitygates/project_status?projectKey=$KEY" \
  | sed -n 's/.*"projectStatus":{"status":"\([A-Z_]*\)".*/\1/p')
# Older servers use "severities", newer ones use "impactSeverities": check both
OLD=$(curl -s "${AUTH[@]}" "$HOST/api/issues/search?componentKeys=$KEY&severities=BLOCKER,CRITICAL&resolved=false&ps=1" | num)
NEW=$(curl -s "${AUTH[@]}" "$HOST/api/issues/search?componentKeys=$KEY&impactSeverities=BLOCKER,HIGH&resolved=false&ps=1" | num)
ALL=$(curl -s "${AUTH[@]}" "$HOST/api/issues/search?componentKeys=$KEY&resolved=false&ps=1" | num)
HOT=$(curl -s "${AUTH[@]}" "$HOST/api/hotspots/search?projectKey=$KEY&ps=1" | sed -n 's/.*"total":\([0-9]*\).*/\1/p' | head -1)
CRIT=$(( ${OLD:-0} > ${NEW:-0} ? ${OLD:-0} : ${NEW:-0} ))

echo "SonarQube quality gate : ${GATE:-UNKNOWN}"
echo "Open issues (all)      : ${ALL:-?}"
echo "Critical/blocker issues: $CRIT"
echo "Security hotspots      : ${HOT:-?} (to review, they do not fail the build)"

if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  {
    echo "### SonarQube results"
    echo "| Check | Result |"
    echo "|---|---|"
    echo "| Quality gate | ${GATE:-UNKNOWN} |"
    echo "| Open issues | ${ALL:-?} |"
    echo "| Critical / blocker issues | $CRIT |"
    echo "| Security hotspots to review | ${HOT:-?} |"
  } >> "$GITHUB_STEP_SUMMARY"
fi

if [ "${GATE:-}" = "ERROR" ]; then echo "FAIL: quality gate failed"; exit 1; fi
if [ "$CRIT" -gt 0 ]; then
  echo "FAIL: $CRIT critical/blocker issue(s) found:"
  curl -s "${AUTH[@]}" "$HOST/api/issues/search?componentKeys=$KEY&severities=BLOCKER,CRITICAL&resolved=false&ps=20" \
    | grep -oE '"(component|line|message)":("([^"\\]|\\.)*"|[0-9]+)' | head -60
  exit 1
fi
echo "PASS: no critical issues"
echo "Other open issues (not critical):"
curl -s "${AUTH[@]}" "$HOST/api/issues/search?componentKeys=$KEY&resolved=false&ps=50" \
  | grep -oE '"(severity|component|line|message)":("([^"\\]|\\.)*"|[0-9]+)' | paste - - - - | head -50
