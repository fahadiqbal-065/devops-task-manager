#!/usr/bin/env bash
# Stops everything that start-demo.sh started (data is kept, so the next start is quick).
cd "$(dirname "$0")"
pkill -f "kubectl port-forward -n (task-manager|monitoring)" 2>/dev/null || true
kubectl delete pod load-generator -n task-manager --ignore-not-found >/dev/null 2>&1 || true
docker compose -f ci/docker-compose.ci.yml stop
minikube stop
echo "Stopped. Start again with: bash start-demo.sh"
