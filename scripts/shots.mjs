// Takes the three dossier screenshots of the dashboard with Playwright's
// bundled Chromium: the board, a protocol's detail view, and a filtered view.
// Animations run to completion before each capture (the dashboard's longest
// entrance is under a second; we wait 2.2 s), so the shots show the settled,
// animated state — not mid-flight frames.
//
//   node scripts/shots.mjs [--dir out] [--viewport 1440x900] [--quality 82]
//
// Reads the dashboard from <dir>/dashboard (the copy main.ts wrote) so the
// shots are of exactly what the grader ships. Writes JPEGs to screenshots/.

import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = join(here, '..');

function arg(name, fallback) {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1];
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  return eq === undefined ? fallback : eq.slice(name.length + 3);
}

const dir = resolve(arg('dir', join(root, 'out')));
const [vw, vh] = arg('viewport', '1440x900').split('x').map(Number);
const quality = Number(arg('quality', '82'));
const waitMs = Number(arg('wait', '2200'));

const dashDir = join(dir, 'dashboard');
if (!existsSync(join(dashDir, 'index.html'))) {
  process.stderr.write(`shots: no dashboard at ${dashDir}: run main.ts first\n`);
  process.exit(2);
}
const data = JSON.parse(readFileSync(join(dir, 'data.js'), 'utf8').replace(/^window\.RADAR=/, '').replace(/;\s*$/, ''));
const top = data.rows[0];
const topSlug = top.slug;
// A filtered view with a visible, meaningful result set: the largest category.
const cats = {};
for (const r of data.rows) cats[r.category || 'Other'] = (cats[r.category || 'Other'] || 0) + 1;
const topCat = Object.entries(cats).sort((a, b) => b[1] - a[1])[0][0];

const shots = [
  { file: '1-board.jpg', hash: '', label: 'board' },
  { file: '2-detail.jpg', hash: `#p=${encodeURIComponent(topSlug)}`, label: `detail of ${top.name} (#1)` },
  { file: '3-filtered.jpg', hash: `#category=${encodeURIComponent(topCat)}`, label: `filtered to ${topCat}` },
];

const outDir = join(root, 'screenshots');
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();

for (const s of shots) {
  // A fresh page per shot: navigating the same page to a new hash alone does
  // not reload it, so the hash state would never apply.
  const page = await browser.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => process.stderr.write(`shots: page error: ${e.message}\n`));
  page.on('console', (m) => { if (m.type() === 'error') process.stderr.write(`shots: console error: ${m.text()}\n`); });
  const url = `file://${join(dashDir, 'index.html')}${s.hash}`;
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForTimeout(waitMs);
  const file = join(outDir, s.file);
  await page.screenshot({ path: file, type: 'jpeg', quality });
  const bytes = statSync(file).size;
  process.stdout.write(`shots: ${s.file} (${s.label}) — ${bytes} bytes, ${vw}x${vh}\n`);
  if (bytes > 524288) process.stderr.write(`shots: WARNING ${s.file} is over the 512 KiB cap\n`);
  if (bytes < 300000 || bytes > 350000) process.stderr.write(`shots: note ${s.file} is outside the 300-350 KB target band\n`);
  await page.close();
}
await browser.close();
process.stdout.write('shots: done\n');
