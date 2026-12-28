#!/usr/bin/env bash
# One command to start the whole project for a live demo on macOS:
#   Jenkins + SonarQube + registry, Kubernetes (Minikube) with the app, Prometheus + Grafana + Alertmanager,
#   traffic for the graphs, and all the web pages opened in the browser.
# Usage:   bash start-demo.sh        (stop everything later with: bash stop-demo.sh)
set -uo pipefail
cd "$(dirname "$0")"
LOGS="$HOME/.devops-demo-logs"; mkdir -p "$LOGS"

step() { printf "\n\033[1;34m==== %s ====\033[0m\n" "$1"; }
ok()   { printf "\033[1;32m✔ %s\033[0m\n" "$1"; }
warn() { printf "\033[1;33m! %s\033[0m\n" "$1"; }

step "1/7 Checking tools"
for t in docker kubectl minikube; do
  command -v "$t" >/dev/null || { echo "Missing $t. Install with: brew install $t"; exit 1; }
done
if ! command -v helm >/dev/null; then
  echo "Installing helm (needed for monitoring)..."; brew install helm || { echo "Could not install helm"; exit 1; }
fi
ok "docker, kubectl, minikube, helm"

step "2/7 Starting Docker Desktop"
if ! docker info >/dev/null 2>&1; then
  open -a Docker
  echo "Waiting for Docker Desktop..."
  for i in $(seq 1 60); do docker info >/dev/null 2>&1 && break; sleep 3; done
fi
docker info >/dev/null 2>&1 || { echo "Docker Desktop did not start. Open it by hand, then run this again."; exit 1; }
ok "Docker is running"

step "3/7 Starting Jenkins, SonarQube and the registry (first time: 5-15 min)"
if [ "${SKIP_JENKINS:-0}" = "1" ]; then
  warn "Skipping Jenkins and SonarQube (SKIP_JENKINS=1)"
else
  docker compose -f ci/docker-compose.ci.yml up -d --build >"$LOGS/ci.log" 2>&1 \
    && ok "Jenkins :8081, SonarQube :9000, registry :5050 starting" \
    || { warn "CI tools did not start, see $LOGS/ci.log"; tail -20 "$LOGS/ci.log"; }
fi

step "4/7 Starting Kubernetes (Minikube)"
if ! minikube status >/dev/null 2>&1; then
  minikube start || { echo "Minikube did not start"; exit 1; }
fi
ok "Minikube is running"
echo "Building the latest app images inside Minikube (about 1 min)..."
minikube image build -t tm-backend:v1 ./backend  >"$LOGS/build-backend.log" 2>&1  || { warn "backend build failed, see $LOGS/build-backend.log"; }
minikube image build -t tm-frontend:v1 ./frontend >"$LOGS/build-frontend.log" 2>&1 || { warn "frontend build failed, see $LOGS/build-frontend.log"; }
kubectl apply -f k8s/ >/dev/null
# Make sure the pods run the images that were just built
kubectl set image deployment/backend backend=tm-backend:v1 -n task-manager >/dev/null
kubectl set image deployment/frontend frontend=tm-frontend:v1 -n task-manager >/dev/null
kubectl rollout restart deployment/backend deployment/frontend -n task-manager >/dev/null
for d in postgres backend frontend; do kubectl rollout status deployment/$d -n task-manager --timeout=300s >/dev/null; done
ok "App deployed in namespace task-manager"
kubectl get pods -n task-manager

step "5/7 Starting monitoring (first time: 3-5 min)"
if ! helm status monitoring -n monitoring >/dev/null 2>&1; then
  bash monitoring/install.sh >"$LOGS/monitoring.log" 2>&1 || { warn "Monitoring install failed, see $LOGS/monitoring.log"; tail -20 "$LOGS/monitoring.log"; }
else
  kubectl apply -f monitoring/podmonitor-backend.yaml -f monitoring/alerts.yaml -f monitoring/grafana-dashboard.yaml >/dev/null
fi
kubectl rollout status deployment/monitoring-grafana -n monitoring --timeout=300s >/dev/null 2>&1
ok "Prometheus, Grafana, Alertmanager in namespace monitoring"
kubectl get pod load-generator -n task-manager >/dev/null 2>&1 || bash monitoring/load-test.sh start >/dev/null
ok "Traffic generator running (fills the Grafana graphs)"

step "6/7 Connecting the web pages"
pkill -f "kubectl port-forward -n (task-manager|monitoring)" 2>/dev/null || true
sleep 1
pf() { nohup kubectl port-forward -n "$1" "svc/$2" "$3" >"$LOGS/pf-$2.log" 2>&1 & }
pf task-manager frontend 8085:80
pf monitoring monitoring-grafana 3000:80
pf monitoring monitoring-kube-prometheus-prometheus 9090:9090
pf monitoring monitoring-kube-prometheus-alertmanager 9093:9093
sleep 4
ok "Port forwards started"

J=skip; S=skip
[ "${SKIP_JENKINS:-0}" = "1" ] || echo "Waiting for Jenkins and SonarQube to be ready..."
[ "${SKIP_JENKINS:-0}" = "1" ] || for i in $(seq 1 100); do
  J=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:8081/login)
  S=$(curl -s http://localhost:9000/api/system/status | grep -o '"status":"UP"')
  [ "$J" = "200" ] && [ -n "$S" ] && break
  sleep 6
done
if [ "$J" != skip ]; then
  [ "$J" = "200" ] && ok "Jenkins ready" || warn "Jenkins is still starting, refresh its page in a minute"
  [ -n "${S:-}" ] && ok "SonarQube ready" || warn "SonarQube is still starting, refresh its page in a minute"
fi

step "7/7 Opening everything in the browser"
for url in \
  "https://github.com/fahadiqbal-065/devops-task-manager" \
  "https://github.com/fahadiqbal-065/devops-task-manager/actions" \
  "http://localhost:8081/job/task-manager-pipeline/" \
  "http://localhost:9000/dashboard?id=devops-task-manager" \
  "http://localhost:8085" \
  "http://localhost:3000/d/task-manager" \
  "http://localhost:9090/alerts" \
  "http://localhost:9093" \
  "http://32.196.226.33:8080"; do
  open "$url"; sleep 1
done

cat <<'MSG'

=====================================================================
 Everything is running. Logins:
   Jenkins     http://localhost:8081        admin / admin123
   SonarQube   http://localhost:9000        admin / DevOps-Project-2026!
               (shows the project after the first Jenkins build)
   App (K8s)   http://localhost:8085
   Grafana     http://localhost:3000        admin / admin123
   Prometheus  http://localhost:9090
   Alertmanager http://localhost:9093
   App (AWS)   http://32.196.226.33:8080    (only if the EC2 server is still running)

 Live demo commands:
   kubectl get all -n task-manager
   kubectl scale deployment backend -n task-manager --replicas=5     # scaling
   kubectl delete pod -n task-manager -l app=backend --wait=false    # self-healing
   kubectl scale deployment backend -n task-manager --replicas=0     # fire the alert (wait ~1-2 min)
   kubectl scale deployment backend -n task-manager --replicas=3     # recover

 In Jenkins click "Build Now" to run the full pipeline (about 5 min).
 Stop everything afterwards with:  bash stop-demo.sh
=====================================================================
MSG
