// Screenshots of Jenkins, SonarQube, the registry and the staging app after a Jenkins build.
const fs = require('fs');
const { browser, go, shot, terminal, tryGoto } = require('./lib');

const J = 'http://localhost:8081';
const JOB = `${J}/job/task-manager-pipeline`;
const N = process.env.BUILD_NO || '1';

(async () => {
  const { b, ctx } = await browser();
  const page = await ctx.newPage();

  // ---- Jenkins
  await page.goto(`${J}/login`);
  await page.fill('input[name="j_username"]', 'admin');
  await page.fill('input[name="j_password"]', 'admin123');
  await page.keyboard.press('Enter');
  await page.waitForLoadState('networkidle');
  await shot(page, '01-jenkins-dashboard');

  await page.goto(JOB, { waitUntil: 'networkidle' });
  await shot(page, '02-jenkins-stage-view', { wait: 4000 });

  // Pipeline graph of the build (all stages green)
  await go(page, `${JOB}/${N}/`, 2000);
  const ov = page.getByRole('link', { name: 'Pipeline Overview' }).first();
  if (await ov.count()) { await ov.click(); await page.waitForTimeout(6000); await shot(page, '03-jenkins-pipeline-graph'); }
  await go(page, JOB, 2000);
  const sv = page.getByRole('link', { name: /Stage View/ }).first();
  if (await sv.count()) { await sv.click(); await page.waitForTimeout(6000); await shot(page, '03b-jenkins-stage-view'); }

  await page.goto(`${JOB}/${N}/testReport/`, { waitUntil: 'networkidle' });
  await shot(page, '04-jenkins-test-results', { full: true });

  await page.goto(`${JOB}/${N}/`, { waitUntil: 'networkidle' });
  await shot(page, '05-jenkins-build-artifacts');

  const trivy = `${JOB}/${N}/artifact/reports/trivy-taskmanager_tm-backend_${N}.txt`;
  if (await tryGoto(page, [trivy])) await shot(page, '06-jenkins-trivy-backend-report', { full: true });
  const trivyFe = `${JOB}/${N}/artifact/reports/trivy-taskmanager_tm-frontend_${N}.txt`;
  if (await tryGoto(page, [trivyFe])) await shot(page, '07-jenkins-trivy-frontend-report', { full: true });

  // End of the console log: stage results + "Pipeline passed"
  const consoleText = await (await page.request.get(`${JOB}/${N}/consoleText`)).text();
  const lines = consoleText.split('\n');
  const pick = lines.filter((l) => /\{ \(|passed|PASS|QUALITY GATE|Critical|Registry now|repositories|Staging is live|Pipeline passed|Finished:/.test(l) && !/Tests: \d|[│└]|valueFrom|- name:/.test(l));
  await terminal(ctx, '08-jenkins-console-summary', `Jenkins build #${N} - console output (key lines)`, pick.join('\n'));

  // ---- SonarQube
  await go(page, 'http://localhost:9000/sessions/new', 3000);
  await page.locator('input[name="login"], input#login, input#login-input, input[type="text"]').first().fill('admin');
  await page.locator('input[type="password"]').first().fill(process.env.SONAR_ADMIN_PASSWORD || 'DevOps-Project-2026!');
  await page.keyboard.press('Enter');
  await page.waitForURL((u) => !u.pathname.includes('/sessions/'), { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(3000);
  // Close SonarQube's welcome pop-ups and banners
  async function tidy() {
    for (let i = 0; i < 2; i++) await page.keyboard.press('Escape');
    for (const name of ['Dismiss', 'Got it', 'Close']) {
      const btns = page.getByRole('button', { name });
      for (let k = 0; k < await btns.count(); k++) await btns.nth(k).click({ timeout: 2000 }).catch(() => {});
    }
    await page.locator('button[aria-label*="ismiss"], button[aria-label="Close"]').evaluateAll((els) => els.forEach((e) => e.click())).catch(() => {});
    await page.waitForTimeout(800);
  }
  await tidy();

  await go(page, 'http://localhost:9000/dashboard?id=devops-task-manager', 2000);
  await tidy();
  await shot(page, '09-sonarqube-overview', { wait: 4000 });
  const overall = page.getByText('Overall Code', { exact: false }).first();
  if (await overall.count()) { await overall.click().catch(() => {}); await tidy(); await shot(page, '10-sonarqube-overall-code', { wait: 3000 }); }

  await go(page, 'http://localhost:9000/project/issues?id=devops-task-manager&resolved=false', 2000);
  await tidy();
  await shot(page, '11-sonarqube-issues', { wait: 4000 });

  await go(page, 'http://localhost:9000/security_hotspots?id=devops-task-manager', 2000);
  await shot(page, '12-sonarqube-security-hotspots', { wait: 4000 });

  await go(page, 'http://localhost:9000/project/activity?id=devops-task-manager', 2000);
  await shot(page, '13-sonarqube-activity', { wait: 3000 });

  // ---- Registry + staging deploy
  const cat = await (await page.request.get('http://localhost:5050/v2/_catalog')).text();
  const tagsB = await (await page.request.get('http://localhost:5050/v2/tm-backend/tags/list')).text();
  const tagsF = await (await page.request.get('http://localhost:5050/v2/tm-frontend/tags/list')).text();
  await terminal(ctx, '14-registry-images', 'Container registry (localhost:5050) - pushed by Jenkins',
    `$ curl http://localhost:5050/v2/_catalog\n${cat}\n$ curl http://localhost:5050/v2/tm-backend/tags/list\n${tagsB}\n$ curl http://localhost:5050/v2/tm-frontend/tags/list\n${tagsF}`);

  await go(page, 'http://localhost:8090');
  await page.waitForSelector('#status-text:has-text("Backend OK")', { timeout: 20000 }).catch(() => {});
  await shot(page, '15-staging-app-deployed-by-jenkins');

  // Playwright HTML report from the Jenkins build
  if (process.env.PW_REPORT_URL) {
    await page.goto(process.env.PW_REPORT_URL, { waitUntil: 'networkidle' });
    await shot(page, '17-playwright-html-report', { wait: 3000, full: true });
  }

  // Docker containers running for CI
  if (fs.existsSync('docker-ps.txt')) {
    await terminal(ctx, '16-ci-containers', 'docker ps (Jenkins, SonarQube, registry, staging app)', fs.readFileSync('docker-ps.txt', 'utf8'));
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
