// Live demo control page: shows the pods and alerts, with buttons for the Kubernetes demos.
// Only fixed commands can run (no free text). Protected by a password (basic auth).
const http = require('http');
const { execFile } = require('child_process');

const PORT = 7000;
const PASS = process.env.DEMO_PASSWORD || 'change-me';
const LINKS = JSON.parse(process.env.DEMO_LINKS || '{}');
const NS = ['-n', 'task-manager'];

const ACTIONS = {
  scale5:   { label: 'Scale backend to 5 pods',          args: ['scale', 'deployment/backend', '--replicas=5', ...NS] },
  scale3:   { label: 'Scale backend back to 3 pods',     args: ['scale', 'deployment/backend', '--replicas=3', ...NS] },
  heal:     { label: 'Delete all backend pods (self-healing)', args: ['delete', 'pod', '-l', 'app=backend', '--wait=false', ...NS] },
  outage:   { label: 'Simulate outage (backend to 0) - fires alert in ~1 min', args: ['scale', 'deployment/backend', '--replicas=0', ...NS] },
  recover:  { label: 'Recover (backend to 3)',           args: ['scale', 'deployment/backend', '--replicas=3', ...NS] },
  rollout:  { label: 'Rolling restart of the frontend',  args: ['rollout', 'restart', 'deployment/frontend', ...NS] },
};

const run = (args) => new Promise((res) => execFile('kubectl', args, { timeout: 20000 }, (e, out, err) => res((out || '') + (err || ''))));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

async function alerts() {
  return new Promise((res) => {
    http.get('http://localhost:9090/api/v1/alerts', (r) => {
      let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => {
        try {
          const a = JSON.parse(d).data.alerts.filter((x) => x.labels.alertname.startsWith('TaskManager'));
          res(a.length ? a.map((x) => `${x.labels.alertname}: ${x.state.toUpperCase()}`).join('\n') : 'No Task Manager alerts (all healthy)');
        } catch { res('Prometheus not ready yet'); }
      });
    }).on('error', () => res('Prometheus not reachable'));
  });
}

function authed(req) {
  const h = req.headers.authorization || '';
  const [user, pass] = Buffer.from(h.replace('Basic ', ''), 'base64').toString().split(':');
  return user === 'admin' && pass === PASS;
}

http.createServer(async (req, res) => {
  if (!authed(req)) { res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="demo"' }); return res.end('Login required'); }
  let last = '';
  const m = req.url.match(/^\/action\/(\w+)$/);
  if (req.method === 'POST' && m && ACTIONS[m[1]]) {
    last = `$ kubectl ${ACTIONS[m[1]].args.join(' ')}\n` + (await run(ACTIONS[m[1]].args));
    res.writeHead(303, { Location: '/?done=' + encodeURIComponent(last) }); return res.end();
  }
  const done = new URL(req.url, 'http://x').searchParams.get('done') || '';
  const [pods, deps, al] = await Promise.all([
    run(['get', 'pods', '-o', 'wide', ...NS]),
    run(['get', 'deployments', ...NS]),
    alerts(),
  ]);
  const buttons = Object.entries(ACTIONS).map(([k, v]) =>
    `<form method="post" action="/action/${k}" style="display:inline"><button>${esc(v.label)}</button></form>`).join(' ');
  const links = Object.entries(LINKS).map(([k, v]) => `<a href="${esc(v)}" target="_blank">${esc(k)}</a>`).join(' · ');
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(`<!doctype html><html><head><title>Task Manager - Live DevOps Demo</title>
<meta http-equiv="refresh" content="4; url=/">
<style>body{font-family:system-ui,sans-serif;margin:24px;background:#f4f6f9;color:#1d2633}
h1{margin:0 0 4px}pre{background:#1e1e1e;color:#d4d4d4;padding:12px;border-radius:8px;overflow:auto;font-size:13px}
button{margin:4px 2px;padding:9px 12px;border:0;border-radius:6px;background:#2563eb;color:#fff;cursor:pointer;font-size:14px}
.card{background:#fff;padding:16px;border-radius:10px;margin:12px 0;box-shadow:0 2px 8px rgba(0,0,0,.06)}a{color:#2563eb}</style></head>
<body><h1>Task Manager: live DevOps demo</h1><div>Fahad Iqbal · FA23-BCS-065 · refreshes every 4 seconds</div>
<div class="card"><b>Open:</b> ${links}</div>
<div class="card"><b>Kubernetes demos</b><br>${buttons}${done ? `<pre>${esc(done)}</pre>` : ''}</div>
<div class="card"><b>Deployments (namespace task-manager)</b><pre>$ kubectl get deployments -n task-manager\n${esc(deps)}</pre>
<b>Pods</b><pre>$ kubectl get pods -n task-manager -o wide\n${esc(pods)}</pre></div>
<div class="card"><b>Prometheus alerts</b><pre>${esc(al)}</pre></div></body></html>`);
}).listen(PORT, () => console.log('control page on', PORT));
