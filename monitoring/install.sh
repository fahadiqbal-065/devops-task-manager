#!/usr/bin/env bash
# Installs Prometheus + Grafana + Alertmanager into the "monitoring" namespace on Minikube (Module 7)
# and connects them to the Task Manager app. Needs: minikube running, kubectl, helm (brew install helm).
set -euo pipefail
cd "$(dirname "$0")"

helm repo add prometheus-community https://prometheus-community.github.io/helm-charts >/dev/null 2>&1 || true
helm repo update prometheus-community

echo "Installing kube-prometheus-stack (takes 2-4 minutes)..."
helm upgrade --install monitoring prometheus-community/kube-prometheus-stack \
  --namespace monitoring --create-namespace \
  -f values.yaml --wait --timeout 10m

echo "Adding the app scrape config, alerts and dashboard..."
kubectl apply -f podmonitor-backend.yaml
kubectl apply -f alerts.yaml
kubectl apply -f grafana-dashboard.yaml

kubectl get pods -n monitoring
cat <<'MSG'

Monitoring is installed in its own namespace "monitoring".
Open each one in a separate Terminal tab (keep the tab open while you use it):

  Grafana       kubectl port-forward -n monitoring svc/monitoring-grafana 3000:80
                -> http://localhost:3000   (admin / admin123)
                -> Dashboards -> "Task Manager - Application Overview"

  Prometheus    kubectl port-forward -n monitoring svc/monitoring-kube-prometheus-prometheus 9090:9090
                -> http://localhost:9090   (Status -> Targets, Alerts)

  Alertmanager  kubectl port-forward -n monitoring svc/monitoring-kube-prometheus-alertmanager 9093:9093
                -> http://localhost:9093
MSG
