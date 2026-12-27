#!/usr/bin/env bash
# Scans Docker images with Trivy (Module 8). Fails if any image has a CRITICAL vulnerability that has a fix.
# Also writes readable reports to reports/ (HIGH + CRITICAL) and checks Dockerfiles/K8s files for misconfigurations.
# Usage: bash ci/trivy-scan.sh image1 [image2 ...]
set -uo pipefail
TRIVY_IMAGE="${TRIVY_IMAGE:-aquasec/trivy:0.58.1}"
mkdir -p reports
# Shared cache so the vulnerability database is downloaded only once
CACHE="trivy-cache"
docker volume create "$CACHE" >/dev/null

# Where Trivy sees the project files. Jenkins overrides this (TRIVY_WORK_ARGS="--volumes-from jenkins -w $WORKSPACE")
if [ -n "${TRIVY_WORK_ARGS:-}" ]; then read -r -a WORK <<< "$TRIVY_WORK_ARGS"; else WORK=(-v "$PWD:/work" -w /work); fi

trivy() {
  docker run --rm \
    -v /var/run/docker.sock:/var/run/docker.sock \
    -v "$CACHE":/root/.cache/trivy \
    "${WORK[@]}" \
    -e TRIVY_DB_REPOSITORY="public.ecr.aws/aquasecurity/trivy-db:2,ghcr.io/aquasecurity/trivy-db:2" \
    -e TRIVY_JAVA_DB_REPOSITORY="public.ecr.aws/aquasecurity/trivy-java-db:1,ghcr.io/aquasecurity/trivy-java-db:1" \
    "$TRIVY_IMAGE" "$@"
}

FAILED=0
for IMG in "$@"; do
  NAME=$(echo "$IMG" | tr '/:' '__')
  echo "================ Trivy image scan: $IMG ================"
  # 1) Full report of HIGH and CRITICAL findings (never fails, just for the report)
  trivy image --scanners vuln --severity HIGH,CRITICAL --format table \
    --output "reports/trivy-$NAME.txt" "$IMG"
  cat "reports/trivy-$NAME.txt"
  # 2) The gate: fail on CRITICAL vulnerabilities that already have a fix
  if ! trivy image --scanners vuln --severity CRITICAL --ignore-unfixed --exit-code 1 --quiet "$IMG" >/dev/null; then
    echo "FAIL: $IMG has CRITICAL vulnerabilities"
    FAILED=1
  else
    echo "PASS: $IMG has no fixable CRITICAL vulnerabilities"
  fi
done

echo "================ Trivy config scan (Dockerfiles, Kubernetes, Terraform) ================"
trivy config --severity HIGH,CRITICAL --format table --output reports/trivy-config.txt . || true
cat reports/trivy-config.txt

if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  {
    echo "### Trivy image scan"
    for IMG in "$@"; do
      NAME=$(echo "$IMG" | tr '/:' '__')
      echo "<details><summary>$IMG</summary>"; echo; echo '```'; head -c 60000 "reports/trivy-$NAME.txt"; echo '```'; echo "</details>"
    done
    [ "$FAILED" = 0 ] && echo "**Result: PASS** (no fixable CRITICAL vulnerabilities)" || echo "**Result: FAIL** (CRITICAL vulnerabilities found)"
  } >> "$GITHUB_STEP_SUMMARY"
fi
exit $FAILED
