// Screenshots of the public GitHub pages: pipeline run graph, pull requests, packages.
const { browser, shot } = require('./lib');

const REPO = `https://github.com/${process.env.GITHUB_REPOSITORY}`;
const RUN = process.env.PIPELINE_RUN_ID;

(async () => {
  const { b, ctx } = await browser();
  const page = await ctx.newPage();

  if (RUN) {
    await page.goto(`${REPO}/actions/runs/${RUN}`, { waitUntil: 'networkidle' });
    await shot(page, '40-github-actions-pipeline-graph', { wait: 3000 });
    await shot(page, '41-github-actions-pipeline-summary', { wait: 500, full: true });
  }
  await page.goto(`${REPO}/actions`, { waitUntil: 'networkidle' });
  await shot(page, '42-github-actions-runs', { wait: 2000 });

  await page.goto(`${REPO}/pulls?q=is%3Apr+is%3Aclosed`, { waitUntil: 'networkidle' });
  await shot(page, '43-github-pull-requests', { wait: 2000 });

  await page.goto(`${REPO}/pull/2`, { waitUntil: 'networkidle' });
  await shot(page, '44-github-pr-2-checks', { wait: 2000, full: true });

  await page.goto(`https://github.com/${process.env.GITHUB_REPOSITORY_OWNER}?tab=packages&repo_name=${process.env.GITHUB_REPOSITORY.split('/')[1]}`, { waitUntil: 'networkidle' });
  await shot(page, '45-github-packages', { wait: 2000 });

  await page.goto(`${REPO}/branches`, { waitUntil: 'networkidle' });
  await shot(page, '46-github-branches', { wait: 2000 });

  await page.goto(REPO, { waitUntil: 'networkidle' });
  await shot(page, '47-github-repo-readme', { wait: 2000, full: true });
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
