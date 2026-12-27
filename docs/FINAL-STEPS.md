# Final steps on your Mac (screenshots for the full submission)

Everything is already on GitHub and every pipeline is green. These steps run Jenkins, SonarQube and Grafana on your Mac so you can take the screenshots the brief asks for. About 45 minutes.

📸 = take a screenshot (Cmd + Shift + 4). Crop out your personal browser tabs.

---

## Part A: Get the latest code (2 min)

Open Docker Desktop and wait until it says running. Then in Terminal:

```bash
cd ~/Developer/devops-task-manager
git checkout main
git pull
```

## Part B: GitHub screenshots (5 min, browser only)

Open **https://github.com/fahadiqbal-065/devops-task-manager**

1. 📸 **Actions** tab → click the latest **CI/CD Pipeline** run on `main` → the graph with all 6 green jobs (SonarQube, Build, Trivy, UI tests, Push, Deploy).
2. Scroll down on the same page → 📸 the **summary** (SonarQube results, Trivy results, pushed images, deployed pods).
3. Click the **UI tests (Playwright + Selenium)** job → expand **Run Playwright tests** → 📸 "9 passed". Expand **Run Selenium tests** → 📸 "2 passed".
4. Click the **Trivy image scan** job → expand **Scan images** → 📸 the vulnerability table and "PASS".
5. 📸 **Pull requests → Closed** → PR #2 and #3 merged with reviews.
6. 📸 Repo home page → right side → **Packages** (tm-backend, tm-frontend in GitHub Container Registry).

## Part C: Jenkins + SonarQube (15 min)

```bash
docker compose -f ci/docker-compose.ci.yml up -d --build
```
The first time takes 5–10 minutes (it downloads Jenkins, SonarQube and the plugins).

1. Open **http://localhost:8081** → log in with **admin / admin123**.
2. Click **task-manager-pipeline** → **Build Now**. The first build takes about 5 minutes.
3. 📸 The **Stage View** with all 7 green stages (Checkout → SonarQube → Build → Trivy → UI tests → Push → Deploy).
4. Click the build number (#1) → **Test Result** → 📸 9 tests passed.
5. Same build → **Playwright Report** (left menu) → 📸 the HTML report.
6. Same build → **Build Artifacts** → open `reports/trivy-taskmanager_tm-backend_1.txt` → 📸 the Trivy report.
7. Open **http://localhost:9000** → log in with **admin** / **DevOps-Project-2026!**
   → **Projects** → **Task Manager - DevOps Project** → 📸 the overview (Quality Gate **Passed**, bugs, vulnerabilities, code smells, security hotspots).
   → **Issues** tab → 📸.
8. Open **http://localhost:8090** → 📸 the app deployed by Jenkins (staging).
9. Open **http://localhost:5050/v2/_catalog** → 📸 shows `tm-backend` and `tm-frontend` in the registry.

When you're done, stop it to free memory for Kubernetes:
```bash
docker compose -f ci/docker-compose.ci.yml stop
```

## Part D: Kubernetes + monitoring (20 min)

```bash
brew install helm
minikube start
minikube image build -t tm-backend:v1 ./backend
minikube image build -t tm-frontend:v1 ./frontend
kubectl apply -f k8s/
kubectl rollout status deployment/backend -n task-manager
bash monitoring/install.sh
```
`install.sh` takes 3–5 minutes. Then:

```bash
kubectl get pods -n monitoring
```
📸 All monitoring pods Running, in their own namespace (separate from `task-manager`).

```bash
bash monitoring/load-test.sh start
```

**Grafana.** Open a new Terminal tab (Cmd + T) and keep it open:
```bash
kubectl port-forward -n monitoring svc/monitoring-grafana 3000:80
```
Open **http://localhost:3000** → **admin / admin123** → **Dashboards** → **Task Manager - Application Overview**. Wait 2–3 minutes for the graphs to fill.
📸 The whole dashboard (requests per second, response time, CPU, memory, container health).
📸 Also open **Kubernetes / Compute Resources / Namespace (Pods)** → choose namespace `task-manager` (built-in dashboard).

**Prometheus.** In another new tab:
```bash
kubectl port-forward -n monitoring svc/monitoring-kube-prometheus-prometheus 9090:9090
```
Open **http://localhost:9090** → **Status → Targets** (search "task-manager") → 📸 backend targets UP.
→ **Alerts** → 📸 the 4 Task Manager alert rules (green / inactive).

**Fire the alert.** Back in your first tab:
```bash
kubectl scale deployment backend -n task-manager --replicas=0
```
Wait 2 minutes, refresh Prometheus → **Alerts** → 📸 **TaskManagerBackendDown** is **FIRING** (red).
Grafana → 📸 "Backend pods up" shows **0** in red.

Bring it back:
```bash
kubectl scale deployment backend -n task-manager --replicas=3
bash monitoring/load-test.sh stop
```

## Part E: Clean up

```bash
docker compose -f ci/docker-compose.ci.yml down      # stop Jenkins/SonarQube (add -v to delete their data)
minikube stop
```

If your AWS server from the first demo is still running:
```bash
cd ~/Developer/devops-task-manager/terraform && terraform destroy
```
