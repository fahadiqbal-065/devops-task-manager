// Jenkins CI/CD pipeline (Module 5), same stages as the GitHub Actions pipeline:
//   Checkout -> SonarQube -> Build -> Trivy -> UI tests -> Push to registry -> Deploy (staging)
// Runs in the Jenkins container from ci/docker-compose.ci.yml. Tool containers (scanner, Trivy,
// Playwright) get the workspace through "--volumes-from jenkins".
pipeline {
  agent any

  options {
    timestamps()
    disableConcurrentBuilds()
    buildDiscarder(logRotator(numToKeepStr: '15'))
    timeout(time: 45, unit: 'MINUTES')
  }

  environment {
    TAG            = "${env.BUILD_NUMBER}"
    BACKEND_IMAGE  = "taskmanager/tm-backend:${env.BUILD_NUMBER}"
    FRONTEND_IMAGE = "taskmanager/tm-frontend:${env.BUILD_NUMBER}"
    TEST_NET       = "tm-test-${env.BUILD_NUMBER}"
    VOLS           = "--volumes-from jenkins"
    DB_ENV         = "-e POSTGRES_USER=appuser -e POSTGRES_PASSWORD=apppassword -e POSTGRES_DB=tasksdb"
    APP_ENV        = "-e DB_HOST=postgres -e DB_USER=appuser -e DB_PASSWORD=apppassword -e DB_NAME=tasksdb"
  }

  stages {
    stage('Checkout') {
      steps {
        checkout scm
        sh 'git log -1 --pretty="Commit %h by %an: %s"'
      }
    }

    stage('SonarQube analysis') {
      steps {
        sh '''
          export SONAR_TOKEN=$(bash ci/sonar-setup.sh)
          docker run --rm --user root --network ci-net $VOLS -w "$WORKSPACE" \
            -e SONAR_HOST_URL -e SONAR_TOKEN -e SONAR_USER_HOME="$WORKSPACE/.sonar-cache" \
            sonarsource/sonar-scanner-cli:latest \
            -Dsonar.projectBaseDir="$WORKSPACE" -Dsonar.working.directory="$WORKSPACE/.scannerwork" \
            -Dsonar.qualitygate.wait=true -Dsonar.qualitygate.timeout=300
          bash ci/sonar-check.sh
        '''
      }
    }

    stage('Build images') {
      steps {
        sh '''
          docker build -t "$BACKEND_IMAGE"  ./backend
          docker build -t "$FRONTEND_IMAGE" ./frontend
          docker images | grep "taskmanager/tm-" | head -4
        '''
      }
    }

    stage('Trivy image scan') {
      steps {
        sh 'TRIVY_WORK_ARGS="$VOLS -w $WORKSPACE" bash ci/trivy-scan.sh "$BACKEND_IMAGE" "$FRONTEND_IMAGE"'
      }
      post {
        always { archiveArtifacts artifacts: 'reports/**', allowEmptyArchive: true }
      }
    }

    stage('UI tests (Playwright)') {
      steps {
        sh '''
          docker network create "$TEST_NET"
          docker run -d --name "db-$TAG" --network "$TEST_NET" --network-alias postgres $DB_ENV postgres:16-alpine
          docker run -d --name "be-$TAG" --network "$TEST_NET" --network-alias backend  $APP_ENV "$BACKEND_IMAGE"
          docker run -d --name "fe-$TAG" --network "$TEST_NET" --network-alias frontend "$FRONTEND_IMAGE"

          echo "Waiting for the app to be healthy..."
          for i in $(seq 1 40); do
            BE=$(docker inspect -f '{{.State.Health.Status}}' "be-$TAG")
            FE=$(docker inspect -f '{{.State.Health.Status}}' "fe-$TAG")
            [ "$BE" = healthy ] && [ "$FE" = healthy ] && break
            sleep 3
          done
          echo "backend=$BE frontend=$FE"

          docker run --rm --network "$TEST_NET" $VOLS -w "$WORKSPACE/tests/e2e" \
            -e BASE_URL=http://frontend -e CI=true \
            mcr.microsoft.com/playwright:v1.49.1-noble \
            bash -c "npm ci --no-audit --no-fund && npx playwright test"
        '''
      }
      post {
        always {
          junit allowEmptyResults: true, testResults: 'tests/e2e/test-results/junit.xml'
          publishHTML(target: [reportName: 'Playwright Report', reportDir: 'tests/e2e/playwright-report',
                               reportFiles: 'index.html', keepAll: true, alwaysLinkToLastBuild: true,
                               allowMissing: true])
          sh '''
            docker logs "be-$TAG" > reports-backend.log 2>&1 || true
            docker rm -f "db-$TAG" "be-$TAG" "fe-$TAG" >/dev/null 2>&1 || true
            docker network rm "$TEST_NET" >/dev/null 2>&1 || true
          '''
        }
      }
    }

    stage('Push to registry') {
      steps {
        sh '''
          for APP in backend frontend; do
            for T in "$TAG" latest; do
              docker tag "taskmanager/tm-$APP:$TAG" "$REGISTRY/tm-$APP:$T"
              docker push "$REGISTRY/tm-$APP:$T"
            done
          done
          echo "Registry now has:"; curl -s "http://registry:5000/v2/_catalog"; echo
        '''
      }
    }

    stage('Deploy (staging)') {
      steps {
        sh '''
          # Pull the images that were just pushed and (re)start the staging environment on port 8090
          docker network create tm-staging >/dev/null 2>&1 || true
          docker network connect tm-staging jenkins >/dev/null 2>&1 || true
          docker rm -f tm-staging-fe tm-staging-be >/dev/null 2>&1 || true
          docker inspect tm-staging-db >/dev/null 2>&1 || \
            docker run -d --name tm-staging-db --network tm-staging --network-alias postgres \
              $DB_ENV -v tm-staging-data:/var/lib/postgresql/data --restart unless-stopped postgres:16-alpine
          docker pull "$REGISTRY/tm-backend:$TAG"
          docker pull "$REGISTRY/tm-frontend:$TAG"
          docker run -d --name tm-staging-be --network tm-staging --network-alias backend \
            $APP_ENV --restart unless-stopped "$REGISTRY/tm-backend:$TAG"
          docker run -d --name tm-staging-fe --network tm-staging -p 8090:80 \
            --restart unless-stopped "$REGISTRY/tm-frontend:$TAG"

          for i in $(seq 1 40); do
            curl -fs http://tm-staging-fe/api/health && echo && break
            sleep 3
          done
          curl -fs http://tm-staging-fe/api/health
          echo "Staging is live at http://localhost:8090 (build $TAG)"
        '''
      }
    }
  }

  post {
    success { echo 'Pipeline passed: code checked, images built and scanned, tests passed, pushed and deployed.' }
    failure { echo 'Pipeline FAILED - see the stage that is red.' }
  }
}
