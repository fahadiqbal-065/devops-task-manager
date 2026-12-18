#!/usr/bin/env bash
# One-command local demo for Modules 2 and 3 (Docker + Kubernetes) on macOS.
# Usage (from the project folder):   bash run-demo.sh
# Output is also saved to docs/demo-output.txt for your screenshots/report.
set -uo pipefail
cd "$(dirname "$0")"
mkdir -p docs
exec > >(tee docs/demo-output.txt) 2>&1

step() { printf "\n\033[1;34m==== %s ====\033[0m\n" "$1"; }
need() { command -v "$1" >/dev/null 2>&1 || { echo "MISSING: $1  ->  $2"; MISSING=1; }; }

step "Checking tools"
MISSING=0
need brew      '/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"'
need docker    "brew install --cask docker   (then open Docker Desktop once)"
need kubectl   "brew install kubectl"
need minikube  "brew install minikube"
if [ "$MISSING" = 1 ]; then echo; echo "Install the missing tools above, then run this script again."; exit 1; fi
docker info >/dev/null 2>&1 || { echo "Docker Desktop is not running. Open it, wait for the whale icon, then re-run."; exit 1; }
docker --version; kubectl version --client 2>/dev/null | head -1; minikube version | head -1

step "Module 2: Docker Compose (all 3 tiers)"
docker compose up -d --build || exit 1
echo "Waiting for the app..."
for i in $(seq 1 40); do curl -fs http://localhost:8080/api/health >/dev/null && break; sleep 3; done
docker compose ps
echo; echo "Health:"; curl -s http://localhost:8080/api/health; echo
echo "Tasks:";  curl -s http://localhost:8080/api/tasks; echo
docker images | grep -E "tm-(backend|frontend)"
open http://localhost:8080 2>/dev/null || true
echo; read -r -p "App is open at http://localhost:8080. Take screenshots, then press Enter to continue to Kubernetes... " _
docker compose down

step "Module 3: Kubernetes on Minikube"
minikube status >/dev/null 2>&1 || minikube start --driver=docker || exit 1
minikube image build -t tm-backend:v1 ./backend
minikube image build -t tm-frontend:v1 ./frontend
kubectl apply -f k8s/
echo "Waiting for pods to be ready..."
kubectl wait --for=condition=available deployment --all -n task-manager --timeout=240s
kubectl get all -n task-manager
kubectl get configmap,secret,pvc -n task-manager

step "Scaling backend to 5 replicas"
kubectl scale deployment backend -n task-manager --replicas=5
kubectl rollout status deployment backend -n task-manager --timeout=120s
kubectl get pods -n task-manager -l app=backend -o wide

step "Self-healing: deleting all backend pods"
kubectl delete pod -n task-manager -l app=backend --wait=false
sleep 3; kubectl get pods -n task-manager -l app=backend
kubectl rollout status deployment backend -n task-manager --timeout=120s
echo "New pods (Kubernetes replaced them automatically):"
kubectl get pods -n task-manager -l app=backend

step "Done"
echo "Open the app with:   minikube service frontend -n task-manager"
echo "(keep that terminal open; refresh the page to see 'served by' change between pods)"
echo "Full output saved in docs/demo-output.txt"
