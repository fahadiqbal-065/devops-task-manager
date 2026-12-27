#!/usr/bin/env bash
# Sends steady traffic to the app inside the cluster so the Grafana graphs have data.
# Usage: bash monitoring/load-test.sh start | stop
set -euo pipefail
case "${1:-start}" in
  start)
    kubectl run load-generator -n task-manager --image=curlimages/curl --restart=Never -- \
      sh -c 'i=0; while true; do
               curl -s http://frontend/api/tasks >/dev/null
               curl -s http://frontend/api/health >/dev/null
               curl -s -X POST http://frontend/api/tasks -H "Content-Type: application/json" -d "{\"title\":\"load $i\"}" >/dev/null
               curl -s http://frontend/api/tasks/999999 -X DELETE >/dev/null
               i=$((i+1)); sleep 0.2
             done'
    echo "Load generator started. Stop it with: bash monitoring/load-test.sh stop" ;;
  stop)
    kubectl delete pod load-generator -n task-manager --ignore-not-found ;;
esac
