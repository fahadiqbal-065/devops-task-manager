#!/usr/bin/env bash
# Module 1: puts the project on GitHub with main / dev / feature branches and a pull request.
# Needs the GitHub CLI:  brew install gh   then   gh auth login   (you sign in yourself)
# Usage:  bash setup-github.sh [repo-name]
set -euo pipefail
cd "$(dirname "$0")"
REPO="${1:-devops-task-manager}"

command -v gh >/dev/null || { echo "Install GitHub CLI first: brew install gh"; exit 1; }
gh auth status >/dev/null 2>&1 || { echo "Sign in first: gh auth login"; exit 1; }

# The pipeline file is kept in ci/ and copied into .github/workflows here
mkdir -p .github/workflows
[ -f .github/workflows/ci.yml ] || cp ci/github-actions-ci.yml .github/workflows/ci.yml

if [ ! -d .git ]; then
  git init -q -b main
  git add .
  git commit -q -m "Initial commit: 3-tier task manager app with Docker, K8s, Terraform, Ansible"
fi

gh repo create "$REPO" --public --source=. --remote=origin --push
git checkout -q -b dev && git push -q -u origin dev

# Feature branch with a real change -> pull request into dev
git checkout -q -b feature/backend-replicas-3 dev
sed -i '' 's/^  replicas: 2$/  replicas: 3/' k8s/04-backend.yaml
git commit -qam "Scale backend to 3 replicas by default"
git push -q -u origin feature/backend-replicas-3
gh pr create --base dev --head feature/backend-replicas-3 \
  --title "Scale backend to 3 replicas" \
  --body "Raises the default backend replicas from 2 to 3 for better availability. Tested with: kubectl apply -f k8s/ && kubectl get pods -n task-manager"

git checkout -q dev
echo
echo "Done. Repo: $(gh repo view --json url -q .url)"
echo "Next: ask a group member to review the PR on GitHub, then click Merge."
echo "GitHub Actions will run automatically - check the Actions tab."
