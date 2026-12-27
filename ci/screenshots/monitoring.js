// Screenshots of Grafana, Prometheus and Alertmanager. PHASE=normal (app healthy) or PHASE=alert (backend down).
const fs = require('fs');
const { browser, go, shot, terminal } = require('./lib');

const G = 'http://localhost:3000';
const P = 'http://localhost:9090';
const A = 'http://localhost:9093';
const PHASE = process.env.PHASE || 'normal';


(async () => {
  // Grafana accepts basic auth, so every page is opened already signed in
  const { b, ctx } = await browser({ extraHTTPHeaders: { Authorization: 'Basic ' + Buffer.from('admin:admin123').toString('base64') } });
  const page = await ctx.newPage();
  const plain = await b.newContext({ viewport: { width: 1600, height: 1000 } });
  const prom = await plain.newPage();
  async function promShot(url, name, text) {
    await go(prom, url, 3000);
    if (text) await prom.getByText(text).first().waitFor({ timeout: 30000 }).catch(() => console.log('text not found: ' + text));
    await prom.waitForTimeout(2000);
    await shot(prom, name);
  }

  if (PHASE === 'normal') {
    await go(page, `${G}/d/task-manager/task-manager-application-overview?orgId=1&from=now-15m&to=now`);
    await shot(page, '20-grafana-task-manager-dashboard', { wait: 8000, full: true });

    // Built-in Kubernetes dashboard for the app namespace
    const AUTH = { Authorization: 'Basic ' + Buffer.from('admin:admin123').toString('base64') };
    const res = await page.request.get(`${G}/api/search?query=Namespace%20(Pods)`, { headers: AUTH });
    const list = await res.json().catch(() => []);
    const found = (Array.isArray(list) ? list : []).find((d) => /Compute Resources \/ Namespace \(Pods\)/.test(d.title));
    if (found) {
      await go(page, `${G}${found.url}?orgId=1&var-namespace=task-manager&from=now-15m&to=now`);
      await shot(page, '21-grafana-k8s-namespace-dashboard', { wait: 8000 });
    }

    await go(page, `${G}/dashboards?tag=task-manager`);
    await go(page, `${G}/dashboards`);
    await shot(page, '22-grafana-dashboards-list', { wait: 3000 });

    await promShot(`${P}/targets?search=task-manager`, '23-prometheus-targets', 'task-manager');
    await promShot(`${P}/alerts?search=TaskManager`, '24-prometheus-alert-rules', 'TaskManagerBackendDown');

    const q = 'sum by (route) (rate(http_requests_total{namespace="task-manager"}[1m]))';
    await promShot(`${P}/query?g0.expr=${encodeURIComponent(q)}&g0.tab=graph&g0.range_input=15m`, '25-prometheus-request-rate-query', 'route');
  } else {
    await promShot(`${P}/alerts?search=TaskManagerBackendDown`, '30-prometheus-alert-firing', 'TaskManagerBackendDown');
    const pr = prom.getByText('TaskManagerBackendDown').first();
    await pr.click().catch(() => {});            // open the rule to show the firing alert details
    await prom.waitForTimeout(2000);
    await shot(prom, '30b-prometheus-alert-firing-details');

    await go(prom, `${A}/#/alerts?filter=${encodeURIComponent('{alertname="TaskManagerBackendDown"}')}`, 3000);
    await prom.getByText(/Expand all groups|^\+$/).first().click().catch(() => {});
    await prom.locator('button:has-text("+"), a:has-text("+")').evaluateAll((els) => els.forEach((e) => e.click())).catch(() => {});
    await prom.waitForTimeout(2000);
    await shot(prom, '31-alertmanager-alert');

    await go(page, `${G}/d/task-manager/task-manager-application-overview?orgId=1&from=now-15m&to=now`);
    await shot(page, '32-grafana-backend-down', { wait: 8000 });
  }

  for (const f of fs.readdirSync('.').filter((n) => /^kubectl-.*\.txt$/.test(n)).sort()) {
    const [title, ...rest] = fs.readFileSync(f, 'utf8').split('\n');
    await terminal(ctx, f.replace('.txt', ''), title, rest.join('\n'));
    fs.unlinkSync(f);
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
