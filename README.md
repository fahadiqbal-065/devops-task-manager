# Task Manager: 3-tier DevOps Semester Project

A 3-tier web application (frontend, backend, database) with a full DevOps setup built around it: version control, containers, Kubernetes, infrastructure as code, CI/CD, testing, monitoring and security scanning.

## Architecture

```mermaid
flowchart LR
    Dev[Developer] -->|git push| GH[GitHub repo]
    GH -->|triggers| CI[GitHub Actions / Jenkins]
    CI -->|build + push images| REG[(Docker Hub / ECR)]

    subgraph App["3-tier application"]
      FE["Frontend<br/>Nginx + HTML/JS<br/>port 80"] -->|/api| BE["Backend<br/>Node.js + Express<br/>port 5000"]
      BE --> DB[("PostgreSQL<br/>port 5432<br/>persistent volume")]
    end

    REG --> K8S[Minikube / Kubernetes]
    REG --> EC2[AWS EC2]
    TF[Terraform] -->|creates VPC, SG, EC2| EC2
    ANS[Ansible] -->|installs Docker, deploys app| EC2
    K8S --- App
    EC2 --- App
```

| Tier | Technology | Container |
|------|------------|-----------|
| Presentation | HTML, CSS, JavaScript served by Nginx (Nginx also proxies `/api` to the backend) | `tm-frontend` |
| Application | Node.js 20, Express, REST API, Prometheus `/metrics` | `tm-backend` |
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
| GET | `/metrics` | Prometheus metrics |

## Project structure

```
.
├── frontend/            Nginx + static site, Dockerfile
├── backend/             Node.js API, Dockerfile
├── database/init.sql    Table + sample data
├── docker-compose.yml   Runs all 3 tiers locally
├── k8s/                 Namespace, ConfigMap, Secret, PVC, Deployments, Services
├── terraform/           AWS VPC, subnet, security group, EC2
├── ansible/             Installs Docker on EC2 and deploys the app
├── .github/workflows/   CI pipeline
└── docs/                Demo guide and screenshots
```

## Progress

| # | Module | Tools | Status |
|---|--------|-------|--------|
| 1 | Version control | Git, GitHub | ✅ Done |
| 2 | Containerization | Docker, Docker Hub, EC2 | ✅ Done (ECS in phase 2) |
| 3 | Orchestration | Kubernetes, Minikube | ✅ Done |
| 4 | Automation | Terraform, Ansible | ✅ Done |
| 5 | CI/CD | GitHub Actions, Jenkins | 🟡 Build + smoke-test pipeline done |
| 6 | Testing | Selenium, Playwright | ⏳ Phase 2 |
| 7 | Monitoring | Prometheus, Grafana | ⏳ Phase 2 (`/metrics` endpoint ready) |
| 8 | DevSecOps | SonarQube, Trivy | ⏳ Phase 2 |

---

## 1. Run locally with Docker Compose

Requires Docker Desktop (or Docker Engine + Compose plugin).

```bash
docker compose up -d --build
docker compose ps
```

Open http://localhost:8080. Stop with `docker compose down` (add `-v` to also delete the database volume).

### Push images to Docker Hub

```bash
docker login
export DOCKERHUB_USER=<your-dockerhub-username>     # PowerShell: $env:DOCKERHUB_USER="<name>"
docker compose build
docker compose push backend frontend
```

## 2. Run on Kubernetes (Minikube)

```bash
minikube start

# Build the images inside Minikube so it doesn't need a registry
minikube image build -t tm-backend:v1 ./backend
minikube image build -t tm-frontend:v1 ./frontend

kubectl apply -f k8s/
kubectl get all -n task-manager
kubectl get pvc -n task-manager

minikube service frontend -n task-manager        # opens the app in the browser
```

**Scaling:**
```bash
kubectl scale deployment backend -n task-manager --replicas=4
kubectl get pods -n task-manager -l app=backend
```
Refresh the page a few times: the "served by" name at the bottom changes between backend pods.

**Self-healing:**
```bash
kubectl delete pod -n task-manager -l app=backend --wait=false
kubectl get pods -n task-manager -w              # new pods are created automatically
```

**Persistent data:** add a task, run `kubectl delete pod -n task-manager -l app=postgres`, wait for the new pod, and the task is still there.

Clean up: `kubectl delete namespace task-manager`

## 3. Deploy to AWS with Terraform + Ansible

Requires: AWS account, AWS CLI configured (`aws configure`), Terraform, Ansible (on Windows, run Ansible from WSL), and an SSH key (`ssh-keygen -t rsa -b 4096`).

```bash
cd terraform
cp terraform.tfvars.example terraform.tfvars      # edit my_ip_cidr and key paths
terraform init
terraform plan
terraform apply                                   # creates VPC, subnet, SG, EC2 and writes ansible/inventory.ini

cd ../ansible
ANSIBLE_HOST_KEY_CHECKING=False ansible-playbook -i inventory.ini playbook.yml   # installs Docker, copies code, starts containers
```

Open the `app_url` that Terraform printed (`terraform output app_url`).

> ⚠️ Run `terraform destroy` when you're done so AWS doesn't keep charging you.

Nothing on the server is set up by hand: Terraform creates it, Ansible configures it.

## 4. CI pipeline (GitHub Actions)

`.github/workflows/ci.yml` runs on every push and pull request to `main` or `dev`:
1. Check out code
2. Build Docker images
3. Start all 3 tiers
4. Wait for `/api/health`
5. Create and list a task through the API
6. Tear down

Results are under the **Actions** tab on GitHub.

## Git workflow

- `main`: stable, demo-ready code
- `dev`: integration branch
- `feature/*`: one branch per module/feature, merged into `dev` through a pull request with a review, then `dev` → `main`
