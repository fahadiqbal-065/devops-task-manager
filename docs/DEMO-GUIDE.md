# 50% Demo Guide: what to do tonight and show tomorrow

**What counts as the 50%:** Modules 1–4 complete (Git/GitHub, Docker, Kubernetes, Terraform + Ansible), and Module 5 started (a working GitHub Actions pipeline).

---

## Part A: Install tools (skip what you already have)

| Tool | Windows | Check |
|------|---------|-------|
| Git | https://git-scm.com | `git --version` |
| Docker Desktop | https://www.docker.com/products/docker-desktop | `docker --version` |
| Minikube | `winget install Kubernetes.minikube` | `minikube version` |
| kubectl | `winget install Kubernetes.kubectl` | `kubectl version --client` |
| Terraform | `winget install Hashicorp.Terraform` | `terraform -version` |
| AWS CLI | `winget install Amazon.AWSCLI` | `aws --version` |
| Ansible | Only runs on Linux/macOS: on Windows use WSL (`wsl --install`, then `sudo apt install ansible`) | `ansible --version` |

---

## Part B: Module 1: Git & GitHub (≈15 min)

1. On GitHub, create a new **empty** repo called `devops-task-manager` (no README).
2. Unzip the project, open a terminal in the folder:

```bash
git init
git add .
git commit -m "Initial commit: 3-tier task manager app"
git branch -M main
git remote add origin https://github.com/<your-username>/devops-task-manager.git
git push -u origin main

# dev branch
git checkout -b dev
git push -u origin dev
```

3. **Make a feature branch and pull request** (this is what the teacher wants to see):

```bash
git checkout -b feature/k8s-scaling dev
# make a small change, e.g. in k8s/04-backend.yaml change replicas: 2 -> 3
git add .
git commit -m "Increase backend replicas to 3"
git push -u origin feature/k8s-scaling
```

4. On GitHub: **Pull requests → New → base: `dev` ← compare: `feature/k8s-scaling`** → create.
   Ask a group member to approve it (or add a review comment yourself), then **Merge**.
5. Optional but good: **Settings → Branches → Add rule** for `main`: "Require a pull request before merging".

📸 Screenshots: branches page, the merged PR with review, commit history.

---

## Part C: Module 2: Docker (≈15 min)

```bash
docker compose up -d --build
docker compose ps
docker images | findstr tm-          # Linux/Mac: grep tm-
```

Open http://localhost:8080 → add a task, mark it done, delete one.

Push to Docker Hub:
```bash
docker login
$env:DOCKERHUB_USER="<your-dockerhub-username>"   # PowerShell
docker compose build
docker compose push backend frontend
```

📸 Screenshots: `docker compose ps`, the app in the browser, your Docker Hub repositories page.

Stop it afterwards (frees port 8080 for later): `docker compose down`

---

## Part D: Module 3: Kubernetes on Minikube (≈20 min)

```bash
minikube start --driver=docker
minikube image build -t tm-backend:v1 ./backend
minikube image build -t tm-frontend:v1 ./frontend
kubectl apply -f k8s/
kubectl get pods -n task-manager -w          # wait until all are Running + 1/1, then Ctrl+C
minikube service frontend -n task-manager
```

> On Windows with the Docker driver, keep the `minikube service` terminal open: it creates the tunnel.

**Live demo for the teacher (the impressive part):**

| Show | Command | What they see |
|------|---------|---------------|
| All resources | `kubectl get all -n task-manager` | 2 frontend, 2 backend, 1 postgres pod + services |
| ConfigMap & Secret | `kubectl get configmap,secret -n task-manager` | Config kept out of the image |
| Persistent volume | `kubectl get pvc -n task-manager` | `Bound` 1Gi volume |
| Scaling | `kubectl scale deployment backend -n task-manager --replicas=5` then `kubectl get pods -n task-manager` | 5 backend pods; refresh the browser and the "served by" name changes |
| Self-healing | `kubectl delete pod -n task-manager -l app=backend --wait=false` then `kubectl get pods -n task-manager -w` | Pods terminate and new ones start automatically |
| Data survives | Add a task → `kubectl delete pod -n task-manager -l app=postgres` → wait → refresh | Task is still there (PVC) |

📸 Screenshots: `kubectl get all`, pods after scaling, self-healing, the app via Minikube.

---

## Part E: Module 4: Terraform + Ansible on AWS (≈30 min)

⚠️ Use a free-tier account, and run `terraform destroy` after you've taken screenshots / after the demo.

```bash
aws configure                                   # access key, secret, region us-east-1
ssh-keygen -t rsa -b 4096                       # press Enter for defaults (skip if you have a key)

cd terraform
copy terraform.tfvars.example terraform.tfvars  # Linux/WSL: cp
# edit terraform.tfvars: my_ip_cidr = "<your ip>/32"  (get it from https://ifconfig.me)
terraform init
terraform plan
terraform apply                                 # type yes
```

Then Ansible (from WSL on Windows; open WSL in the same project folder):
```bash
cd ansible
chmod 600 ~/.ssh/id_rsa
ANSIBLE_HOST_KEY_CHECKING=False ansible-playbook -i inventory.ini playbook.yml
```

When it finishes, open the `app_url` that Terraform printed. **No step on the server was done by hand.**

**WSL tip:** if your SSH key was made in Windows, copy it into WSL first:
`cp /mnt/c/Users/<you>/.ssh/id_rsa* ~/.ssh/ && chmod 600 ~/.ssh/id_rsa`
and in `terraform.tfvars` point both key paths at the same key Ansible will use.

📸 Screenshots: `terraform apply` output, the EC2 instance + VPC in the AWS console, the Ansible run summary (`ok=… changed=… failed=0`), the app on the EC2 public IP.

---

## Part F: Module 5 head-start: GitHub Actions (≈5 min)

It already runs when you push. On GitHub open **Actions → CI** → the latest run should be green ✅. Click into it to show each step.

📸 Screenshot: the green pipeline run with its steps.

---

## Suggested presentation order (≈10 minutes)

1. **Architecture** (1 min): show the diagram in the README on GitHub; explain the 3 tiers and that each runs in its own container.
2. **GitHub** (1 min): branches (main / dev / feature), a merged PR with review, README.
3. **Docker** (2 min): Dockerfiles, docker-compose.yml, app running at localhost:8080, images on Docker Hub.
4. **Kubernetes** (3 min): `kubectl get all`, scale to 5, delete a pod and watch it come back, data survives a DB pod restart.
5. **Terraform + Ansible** (2 min): walk through `main.tf` and `playbook.yml`, show the AWS console + app on EC2 (or screenshots if you already destroyed it).
6. **Pipeline** (1 min): green GitHub Actions run.
7. **Next 50%** (30 sec): Playwright tests, SonarQube + Trivy stages, Jenkins pipeline, Prometheus + Grafana in a separate `monitoring` namespace. The backend already exposes `/metrics`.

## Questions the teacher may ask

- **Why does Nginx proxy `/api`?** The browser only talks to one origin, so no CORS problems, and the backend isn't exposed directly.
- **Liveness vs readiness probe?** Liveness (`/api/live`) restarts a stuck container. Readiness (`/api/health`) only sends traffic once the DB is reachable.
- **Why `strategy: Recreate` for Postgres?** The volume is ReadWriteOnce: only one pod can mount it, so the old pod must stop before the new one starts.
- **ConfigMap vs Secret?** ConfigMap holds normal settings (DB host, port). Secret holds the username/password and is kept separate from the image and code.
- **Why Terraform *and* Ansible?** Terraform creates infrastructure (VPC, firewall, server). Ansible configures what runs on the server (Docker, app).
- **Where does the state go?** `terraform.tfstate` is local and git-ignored. In a team it would go to an S3 backend.
