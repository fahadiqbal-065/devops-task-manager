# Task Manager: 3-tier DevOps Semester Project

**Fahad Iqbal · FA23-BCS-065**

A 3-tier web application (frontend, backend, database) with a full DevOps setup built around it: version control, containers, Kubernetes, infrastructure as code, CI/CD, automated testing, security scanning and monitoring.

## Architecture

```mermaid
flowchart LR
    Dev[Developer] -->|git push / pull request| GH[GitHub repo]

    GH -->|triggers| GA[GitHub Actions]
    GH -->|polled| JK[Jenkins]

    subgraph CICD["CI/CD pipeline (same stages in both)"]
      direction LR
      S1[SonarQube<br/>code analysis] --> S2[Build<br/>Docker images] --> S3[Trivy<br/>image scan] --> S4[UI tests<br/>Playwright + Selenium] --> S5[Push to<br/>registry] --> S6[Deploy]
    end
    GA --> S1
    JK --> S1

    S5 --> REG[(GHCR / local registry)]
    S6 --> K8S

    subgraph K8S["Kubernetes (Minikube / kind)"]
      subgraph NS1["namespace: task-manager"]
        FE["Frontend<br/>Nginx + HTML/JS"] -->|/api| BE["Backend<br/>Node.js + Express"]
        BE --> DB[("PostgreSQL<br/>+ persistent volume")]
      end
      subgraph NS2["namespace: monitoring"]
        PR[Prometheus] --> GR[Grafana]
        PR --> AM[Alertmanager]
      end
      PR -.scrapes /metrics.-> BE
    end

    TF[Terraform] -->|VPC, subnet, SG, EC2| EC2[AWS EC2]
    ANS[Ansible] -->|installs Docker, deploys app| EC2
```

| Tier | Technology | Container |
|------|------------|-----------|
| Presentation | HTML, CSS, JavaScript served by Nginx (Nginx also proxies `/api` to the backend) | `tm-frontend` |
| Application | Node.js 22, Express, REST API, Prometheus `/metrics` | `tm-backend` |
| Data | PostgreSQL 16 | `postgres:16-alpine` |

### API

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | DB check, returns the container/pod name serving the request |
| GET | `/api/live` | Liveness check (process only) |
| GET | `/api/tasks` | List tasks |
| POST | `/api/tasks` | Create task `{"title": "..."}` |
| PATCH | `/api/tasks/:id` | Toggle done |
| DELETE | `/api/tasks/:id` | Delete task |
| GET | `/metrics` | Prometheus metrics (request count, response time, CPU, memory) |

## Project structure

```
.
├── frontend/                 Nginx + static site, Dockerfile
├── backend/                  Node.js API, Dockerfile
├── database/init.sql         Table + sample data
├── docker-compose.yml        Runs all 3 tiers locally
├── k8s/                      Namespace, ConfigMap, Secret, PVC, Deployments, Services
├── terraform/                AWS VPC, subnet, security group, EC2
├── ansible/                  Installs Docker on EC2 and deploys the app
├── tests/e2e/                Playwright UI tests
├── tests/selenium/           Selenium UI test
├── sonar-project.properties  SonarQube settings
├── ci/                       SonarQube + Trivy scripts, Jenkins setup (docker-compose.ci.yml)
├── Jenkinsfile               Jenkins pipeline
├── .github/workflows/        GitHub Actions pipeline + checks
├── monitoring/               Prometheus, Grafana, alerts (kube-prometheus-stack)
└── docs/                     Presentation guide (DEMO-GUIDE.md), Mac screenshot steps (FINAL-STEPS.md)
```

## Modules

| # | Module | Tools | Where |
|---|--------|-------|-------|
| 1 | Version control | Git, GitHub | branches `main` / `dev` / `feature/*`, pull requests with review |
| 2 | Containerization | Docker, Docker Compose, GHCR, AWS EC2 | `*/Dockerfile`, `docker-compose.yml` |
| 3 | Orchestration | Kubernetes, Minikube | `k8s/` |
| 4 | Automation | Terraform, Ansible | `terraform/`, `ansible/` |
| 5 | CI/CD | GitHub Actions, Jenkins | `.github/workflows/pipeline.yml`, `Jenkinsfile` |
| 6 | Testing | Playwright, Selenium | `tests/` |
| 7 | Monitoring | Prometheus, Grafana, Alertmanager | `monitoring/` |
| 8 | DevSecOps | SonarQube, Trivy | `sonar-project.properties`, `ci/` |

---

## 1. Run locally with Docker Compose

Requires Docker Desktop.

```bash
docker compose up -d --build
docker compose ps
```

Open http://localhost:8080. Stop with `docker compose down` (add `-v` to also delete the database volume).

## 2. Run on Kubernetes (Minikube)

```bash
minikube start
minikube image build -t tm-backend:v1 ./backend
minikube image build -t tm-frontend:v1 ./frontend
kubectl apply -f k8s/
kubectl get all -n task-manager
minikube service frontend -n task-manager        # opens the app
```

- **Scaling:** `kubectl scale deployment backend -n task-manager --replicas=5`. Refresh the page and the "served by" pod name changes.
- **Self-healing:** `kubectl delete pod -n task-manager -l app=backend --wait=false`, then `kubectl get pods -n task-manager -w`.
- **Persistent data:** add a task, delete the postgres pod, and the task is still there after the new pod starts.

## 3. Deploy to AWS with Terraform + Ansible

```bash
cd terraform && terraform init && terraform apply      # creates VPC, subnet, SG, EC2 + ansible/inventory.ini
cd ../ansible && ANSIBLE_HOST_KEY_CHECKING=False ansible-playbook -i inventory.ini playbook.yml
terraform -chdir=../terraform output app_url           # open this
```

Nothing on the server is set up by hand. Run `terraform destroy` when you're done so AWS stops charging.

## 4. CI/CD pipeline

Both pipelines run the same stages, in the order the project brief asks for:

| Stage | What happens | Fails the build when |
|---|---|---|
| 1. Checkout | Gets the code from GitHub | |
| 2. SonarQube | Analyses code quality, bugs and security issues (JS, HTML, CSS, Dockerfiles, Kubernetes, Terraform) | Quality gate fails or any BLOCKER/CRITICAL issue |
| 3. Build | Builds the frontend and backend images | Build error |
| 4. Trivy | Scans both images for known vulnerabilities, plus Dockerfile/K8s/Terraform misconfigurations | Any CRITICAL vulnerability that has a fix |
| 5. UI tests | Starts the 3 tiers and runs Playwright (9 tests) and Selenium (2 tests) | Any test fails |
| 6. Push | Pushes the tested images to the registry | |
| 7. Deploy | Deploys the new images and runs a smoke test | Rollout or smoke test fails |

### GitHub Actions

`.github/workflows/pipeline.yml` runs automatically on every push and pull request to `main` or `dev`. Push and deploy run only for pushes to `main`. Images go to **GitHub Container Registry** (`ghcr.io/<owner>/tm-backend`, `tm-frontend`) and are deployed to a **Kubernetes (kind) cluster**. Results are on the **Actions** tab; each run has a summary with the SonarQube and Trivy results and downloadable reports (Playwright HTML report, Trivy reports).

Two extra workflows prove the other setups work: **Jenkins check** runs the Jenkins pipeline on GitHub's servers, and **Monitoring check** installs the monitoring stack on a test cluster and checks that the "backend down" alert fires.

### Jenkins (runs on your machine)

```bash
docker compose -f ci/docker-compose.ci.yml up -d --build
```

| Tool | URL | Login |
|---|---|---|
| Jenkins | http://localhost:8081 | admin / admin123 |
| SonarQube | http://localhost:9000 | admin / `DevOps-Project-2026!` (set by the pipeline on its first run) |
| Local registry | http://localhost:5050/v2/_catalog | |
| Staging app (deployed by Jenkins) | http://localhost:8090 | |

The job **task-manager-pipeline** is created automatically. It checks GitHub every 2 minutes and builds new commits on `main`; click **Build Now** to run it straight away. Jenkins keeps the test results (JUnit), the Playwright HTML report and the Trivy reports for each build.

## 5. Testing

```bash
# with the app running on http://localhost:8080
cd tests/e2e && npm ci && npx playwright install chromium && npx playwright test
npx playwright show-report                      # HTML report

pip install -r tests/selenium/requirements.txt
pytest tests/selenium -v
```

Playwright tests: page loads, backend and database status, add a task, task is saved (survives reload), mark done and undo, delete, empty task rejected, health API, API validation.

## 6. Monitoring (Prometheus + Grafana)

Runs in its own `monitoring` namespace, separate from the app and from the CI/CD tools, so it keeps working even if the pipeline fails.

```bash
brew install helm
bash monitoring/install.sh                      # kube-prometheus-stack + scrape config + alerts + dashboard
bash monitoring/load-test.sh start              # traffic for the graphs (stop: ... stop)
kubectl port-forward -n monitoring svc/monitoring-grafana 3000:80
```

Grafana: http://localhost:3000 (admin / admin123) → **Task Manager - Application Overview**: backend pods up, requests per second, response time (p50/p95/p99), CPU and memory per pod, container health, HTTP status codes, restarts.

Alerts (`monitoring/alerts.yaml`):

| Alert | Fires when |
|---|---|
| TaskManagerBackendDown | No backend pod answers for 1 minute |
| TaskManagerHighCPU | A pod uses more than 80% of its CPU limit for 2 minutes |
| TaskManagerHighErrorRate | More than 5% of requests return 5xx for 2 minutes |
| TaskManagerPodRestarting | A container restarts more than twice in 10 minutes |

Try it: `kubectl scale deployment backend -n task-manager --replicas=0`, wait 1–2 minutes, then check Prometheus → Alerts, or Alertmanager at http://localhost:9093 after `kubectl port-forward -n monitoring svc/monitoring-kube-prometheus-alertmanager 9093:9093`. Scale back to 2 afterwards.

## Git workflow

- `main`: stable code; every push runs the full pipeline including push and deploy
- `dev`: integration branch
- `feature/*`: one branch per change, merged into `dev` through a reviewed pull request, then `dev` → `main`
