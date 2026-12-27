# Final presentation guide (full project, about 15 minutes)

## Before class (20 min)

1. Open Docker Desktop and wait until it's running.
2. Start the CI tools and Kubernetes:
   ```bash
   cd ~/Developer/devops-task-manager
   docker compose -f ci/docker-compose.ci.yml up -d
   minikube start
   kubectl get pods -n task-manager      # all Running
   kubectl get pods -n monitoring        # all Running
   bash monitoring/load-test.sh start
   ```
3. In two extra Terminal tabs, keep these running:
   ```bash
   kubectl port-forward -n monitoring svc/monitoring-grafana 3000:80
   kubectl port-forward -n monitoring svc/monitoring-kube-prometheus-prometheus 9090:9090
   ```
4. Open these browser tabs, in this order, and close personal tabs:
   - GitHub repo (README with the diagram)
   - GitHub **Actions** → the latest green **CI/CD Pipeline** run on `main`
   - Jenkins http://localhost:8081 → task-manager-pipeline
   - SonarQube http://localhost:9000 → the project
   - Grafana http://localhost:3000 → Task Manager - Application Overview
   - Prometheus http://localhost:9090 → Alerts
5. Have your report with all screenshots open as a backup.

## The presentation

**1. Introduction (1 min)**
> "My project is a 3-tier Task Manager app (Nginx frontend, Node.js backend, PostgreSQL database) with a complete DevOps setup. All 8 modules are done."

Show the README architecture diagram and walk along it: developer pushes → pipeline → registry → Kubernetes → monitoring.

**2. Modules 1–4, quick recap (2 min)**
- GitHub: branches main/dev/feature, PRs #1–#3 merged with reviews.
- Docker: Dockerfiles, docker-compose, images in GitHub Container Registry (**Packages** on the repo page).
- Kubernetes: `kubectl get all -n task-manager`, then `kubectl scale deployment backend -n task-manager --replicas=5` and delete a pod to show self-healing.
- Terraform + Ansible: show `terraform/main.tf` and `ansible/playbook.yml`, and the screenshots from the AWS run.

**3. CI/CD pipeline, Module 5 (3 min)**
> "The pipeline runs automatically on every push and pull request, in GitHub Actions and in Jenkins, with the same stages."

Show the GitHub Actions run graph:
> "First SonarQube checks the code, then the images are built, Trivy scans them, the UI tests run, and only if everything passes are the images pushed to the registry and deployed to Kubernetes."

Show the run summary (SonarQube table, Trivy results, deployed pods). Then show Jenkins: Stage View with 7 green stages, and click **Build Now** if there's time (about 5 minutes).

**4. Testing, Module 6 (2 min)**
> "I wrote 9 Playwright tests and 2 Selenium tests for the main user flows: open the app, add a task, see it saved after reload, mark it done, delete it, and empty tasks are rejected."

Show `tests/e2e/tests/tasks.spec.js` briefly, then the Jenkins **Test Result** page and the **Playwright Report**.
> "If any test fails, the pipeline stops and nothing is pushed or deployed."

**5. DevSecOps, Module 8 (2 min)**
- SonarQube: quality gate **Passed**, the issues and security hotspots.
  > "SonarQube also checks the Dockerfiles, Kubernetes files and Terraform. It found real problems in my Terraform: the EC2 server allowed the old insecure metadata service, so the pipeline failed. I fixed it by requiring IMDSv2 and encrypting the disk."
- Trivy: show the report.
  > "Trivy scans both images. The build fails on any critical vulnerability that has a fix. To pass it I updated to Node 22, applied OS updates and removed npm from the running image."

**6. Monitoring, Module 7 (3 min)**
> "Monitoring runs in its own namespace, separate from the app and from Jenkins, so it keeps working even if the pipeline fails."

`kubectl get pods -n monitoring`, then the Grafana dashboard: requests per second, response time, CPU and memory per pod, container health.

Live alert demo:
```bash
kubectl scale deployment backend -n task-manager --replicas=0
```
> "I've stopped the backend. In about a minute the TaskManagerBackendDown alert fires."

Show Prometheus → Alerts (pending → firing) and Grafana "Backend pods up" = 0. Then:
```bash
kubectl scale deployment backend -n task-manager --replicas=3
```

**7. Wrap-up (30 sec)**
> "So a push to GitHub is checked by SonarQube, built, scanned by Trivy, tested with Playwright and Selenium, pushed to the registry and deployed to Kubernetes automatically, and Prometheus and Grafana monitor it separately. The cloud setup is created by Terraform and configured by Ansible, with nothing done by hand."

## Requirements checklist

| Brief says | Where it is |
|---|---|
| Branches, PRs, code review, README | GitHub: main/dev/feature, PRs #1–#3, README.md |
| Dockerfiles, docker-compose | `backend/Dockerfile`, `frontend/Dockerfile`, `docker-compose.yml` |
| Push images to a registry | GitHub Container Registry (pipeline), local registry (Jenkins) |
| Run on cloud (EC2) | Terraform + Ansible run, screenshots in report |
| Deployments, Services, ConfigMaps, Secrets, persistent volume | `k8s/` |
| Scaling + self-healing | `kubectl scale`, delete pod demo |
| Terraform (EC2, VPC, security groups) | `terraform/main.tf` |
| Ansible (Docker, packages, users, deploy app) | `ansible/playbook.yml` |
| Pipeline on every push/PR: checkout, build, tests, scans, push, deploy | `.github/workflows/pipeline.yml`, `Jenkinsfile` |
| UI tests for main flows, run in CI, stop on failure | `tests/e2e`, `tests/selenium` |
| Prometheus metrics (CPU, memory, requests, response time, health) | `backend/server.js` `/metrics`, `monitoring/` |
| Grafana dashboards | `monitoring/grafana-dashboard.yaml` |
| At least one alert | `monitoring/alerts.yaml` (4 alerts) |
| Monitoring separate from CI/CD | `monitoring` namespace |
| SonarQube + Trivy as pipeline stages, fail on critical | `ci/sonar-check.sh`, `ci/trivy-scan.sh` |

## Questions your teacher may ask

| Question | Short answer |
|---|---|
| Why does the pipeline fail on critical issues? | So insecure or broken code never reaches the registry or the cluster. It happened: SonarQube failed the build on my Terraform until I fixed it. |
| Why GitHub Container Registry and not Docker Hub? | It's a container registry like Docker Hub, built into GitHub, so the pipeline can push with its own token without storing a separate password. |
| How do the tests run in the pipeline? | The pipeline starts all 3 tiers with Docker, then Playwright and Selenium open the app in a headless Chrome and click through it like a user. |
| What does Trivy check? | Known vulnerabilities (CVEs) in the OS packages and libraries inside each image, and misconfigurations in Dockerfiles, Kubernetes and Terraform files. |
| What does SonarQube check? | Bugs, code smells, security issues and hotspots in the JavaScript, HTML, CSS and infrastructure code, plus a quality gate. |
| How does Prometheus get the app's metrics? | The backend exposes `/metrics` using prom-client. A PodMonitor tells Prometheus to scrape every backend pod every 15 seconds. |
| Where do CPU and memory come from? | From cAdvisor in the kubelet and from kube-state-metrics, which kube-prometheus-stack installs. |
| Why is monitoring in a separate namespace? | So it's independent of the app and the pipeline: if a deploy or the pipeline fails, monitoring keeps running and can alert us. |
| Why the same stages in Jenkins and GitHub Actions? | The brief lists both tools. GitHub Actions runs in the cloud on every push; Jenkins shows the same pipeline on our own server. |
| How does Jenkins get configured? | Configuration as code (JCasC): the admin user, settings and the pipeline job are created from `ci/jenkins/casc.yaml` when it starts. |
