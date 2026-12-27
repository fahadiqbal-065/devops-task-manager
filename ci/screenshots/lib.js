// Helpers to take report screenshots of the real tools with a headless browser.
const fs = require('fs');
const path = require('path');
const { chromium } = require('@playwright/test');

const OUT = process.env.SHOT_DIR || 'screenshots';
fs.mkdirSync(OUT, { recursive: true });

async function browser(extra = {}) {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1, ...extra });
  return { b, ctx };
}

// Open a page, retrying if a redirect interrupts the navigation
async function go(page, url, settle = 1000) {
  for (let i = 0; i < 4; i++) {
    try {
      await page.goto(url, { waitUntil: 'load', timeout: 45000 });
      await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(settle);
      return;
    } catch (e) {
      console.log(`retry ${url}: ${e.message.split('\n')[0]}`);
      await page.waitForTimeout(3000);
    }
  }
  throw new Error(`Could not open ${url}`);
}

async function shot(page, name, { full = false, wait = 1500 } = {}) {
  await page.waitForTimeout(wait);
  const file = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: full });
  console.log('saved', file);
}

// Renders real command output as a terminal-style image
async function terminal(ctx, name, title, text) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const page = await ctx.newPage();
  await page.setContent(`<html><body style="margin:0;background:#1e1e1e">
    <div style="font:13px Menlo,Consolas,monospace;color:#d4d4d4;padding:0">
      <div style="background:#333;color:#ccc;padding:8px 14px;font:12px sans-serif">${esc(title)}</div>
      <pre style="margin:0;padding:14px 16px;white-space:pre;line-height:1.45">${esc(text)}</pre>
    </div></body></html>`);
  const h = await page.evaluate(() => document.body.scrollHeight);
  await page.setViewportSize({ width: 1600, height: Math.min(Math.max(h, 200), 3000) });
  await shot(page, name, { wait: 200 });
  await page.close();
}

async function tryGoto(page, urls) {
  for (const u of urls) {
    try {
      const r = await page.goto(u, { waitUntil: 'networkidle', timeout: 30000 });
      if (r && r.status() < 400) return u;
    } catch (e) { /* try next */ }
  }
  return null;
}

module.exports = { browser, go, shot, terminal, tryGoto, OUT };
