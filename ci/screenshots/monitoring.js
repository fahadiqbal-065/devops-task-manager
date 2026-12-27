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

    await go(page, `${P}/targets?search=task-manager`);
    await shot(page, '23-prometheus-targets', { wait: 4000 });

    await go(page, `${P}/alerts?search=TaskManager`);
    await shot(page, '24-prometheus-alert-rules', { wait: 4000 });

    const q = 'sum by (route) (rate(http_requests_total{namespace="task-manager"}[1m]))';
    await go(page, `${P}/query?g0.expr=${encodeURIComponent(q)}&g0.tab=graph&g0.range_input=15m`);
    await shot(page, '25-prometheus-request-rate-query', { wait: 5000 });
  } else {
    await go(page, `${P}/alerts?search=TaskManager`);
    await shot(page, '30-prometheus-alert-firing', { wait: 4000 });

    await go(page, `${A}/#/alerts`);
    await shot(page, '31-alertmanager-alert', { wait: 4000 });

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
