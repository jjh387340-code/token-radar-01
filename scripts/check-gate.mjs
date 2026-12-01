// Local replica of the sealed gate's seven rows, run against /output (or --dir).
// It does not run the page and does not score anything — it only checks the
// files the gate checks, with the same limits the rules state.
//
//   node scripts/check-gate.mjs [--dir out] [--snapshot <snapshot.json>]
//
// Exit 0 when every row passes, 1 otherwise. Prints one line per row.

import { existsSync, lstatSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from '../vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = join(here, '..');

function arg(name, fallback) {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1];
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  return eq === undefined ? fallback : eq.slice(name.length + 3);
}

const dir = arg('dir', join(root, 'out'));
const snapshotPath = arg('snapshot', join(root, '..', 'token-radar-scratch', 'kit', 'input', 'snapshot.json'));

const results = [];
function row(name, ok, detail) {
  results.push({ name, ok, detail });
  process.stdout.write(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}\n`);
}

const PLAIN_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** Every regular file under a directory, relative paths, dot-dirs refused. */
function walk(d, rel = '') {
  const out = [];
  for (const e of readdirSync(join(d, rel), { withFileTypes: true })) {
    const p = rel === '' ? e.name : `${rel}/${e.name}`;
    if (e.isDirectory()) {
      if (e.name.startsWith('.')) throw new Error(`${p} is a dot-directory`);
      out.push(...walk(d, p));
    } else if (e.isFile()) out.push(p);
    else throw new Error(`${p} is neither a file nor a directory`);
  }
  return out.sort();
}

/** PNG/JPEG dimensions from the header, no decoder needed. */
function imageSize(buf, name) {
  if (buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { type: 'png', width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    let off = 2;
    while (off + 9 < buf.length) {
      if (buf[off] !== 0xff) break;
      const marker = buf[off + 1];
      const len = buf.readUInt16BE(off + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { type: 'jpeg', height: buf.readUInt16BE(off + 5), width: buf.readUInt16BE(off + 7) };
      }
      off += 2 + len;
    }
  }
  throw new Error(`${name} is neither a whole PNG nor a JPEG`);
}

// ---- 1. dashboard_files ----
try {
  const dashDir = join(dir, 'dashboard');
  const files = walk(dashDir);
  const total = files.reduce((n, f) => n + statSync(join(dashDir, f)).size, 0);
  const hasHtml = files.includes('index.html');
  const hasCss = files.some((f) => f.endsWith('.css'));
  const hasJs = files.some((f) => f.endsWith('.js'));
  const badName = files.find((f) => !PLAIN_NAME.test(f.split('/').pop()));
  let netRef = null;
  const attrRe = /(?:href|src|action|poster|data)\s*=\s*["']https?:\/\/[^"']*["']/i;
  const importRe = /(?:from\s+["']|import\s*\(\s*["']|require\s*\(\s*["'])https?:\/\//;
  for (const f of files) {
    const text = readFileSync(join(dashDir, f), 'utf8');
    if (f.endsWith('.html') && attrRe.test(text)) { netRef = `${f}: http(s) URL in an HTML attribute`; break; }
    if ((f.endsWith('.css') || f.endsWith('.js') || f.endsWith('.html')) && /https?:\/\//.test(text) && (f.endsWith('.css') || importRe.test(text) || (f.endsWith('.html') && /<style[^>]*>[^<]*https?:\/\//.test(text)))) {
      // A CSS file or a JS import naming http(s); visible text and comments may carry URLs.
      if (f.endsWith('.css') && /url\(\s*["']?https?:\/\//.test(text)) { netRef = `${f}: http(s) URL in CSS`; break; }
      if (f.endsWith('.js') && importRe.test(text)) { netRef = `${f}: http(s) URL in a JS import`; break; }
      if (f.endsWith('.html') && attrRe.test(text)) { netRef = `${f}: http(s) URL in HTML`; break; }
    }
  }
  const ok = hasHtml && hasCss && hasJs && files.length <= 400 && total <= 4_194_304 && !badName && !netRef;
  row('dashboard_files', ok, `${files.length} files, ${total} bytes, index.html/css/js present${badName ? `; bad name ${badName}` : ''}${netRef ? `; ${netRef}` : ''}`);
} catch (e) {
  row('dashboard_files', false, String(e.message));
}

// ---- snapshot + board ----
let snapshot = null;
try {
  snapshot = JSON.parse(readFileSync(snapshotPath, 'utf8'));
} catch (e) {
  process.stderr.write(`check-gate: cannot read snapshot at ${snapshotPath}: ${e.message}\n`);
}
let board = null;
let boardBytes = 0;
try {
  const raw = readFileSync(join(dir, 'board.json'));
  boardBytes = raw.length;
  const parsed = JSON.parse(raw.toString('utf8'));
  board = Array.isArray(parsed) ? parsed : parsed.rows;
} catch (e) {
  row('board_file', false, `board.json unreadable: ${e.message}`);
}

// ---- 2. board_file ----
if (board) {
  const slugs = new Set((snapshot?.protocols ?? []).map((p) => p.slug));
  const bad = [];
  for (const r of board) {
    if (typeof r.slug !== 'string' || r.slug.length < 1 || r.slug.length > 128 || /\s/.test(r.slug) || !slugs.has(r.slug)) bad.push(`bad slug ${r.slug}`);
    else if (typeof r.name !== 'string' || r.name.length === 0) bad.push(`empty name ${r.slug}`);
    else if (!Number.isSafeInteger(r.rank) || r.rank <= 0) bad.push(`bad rank ${r.slug}`);
    else if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 100_000_000_000_000) bad.push(`bad implied value ${r.slug}`);
    else if (!Array.isArray(r.farm_steps)) bad.push(`no farm_steps ${r.slug}`);
    if (bad.length >= 3) break;
  }
  const dupes = board.length - new Set(board.map((r) => r.slug)).size;
  const allSame = board.length >= 2 && board.every((r) => r.implied_value_usd === board[0].implied_value_usd);
  const ok = board.length >= 100 && board.length <= 4000 && boardBytes <= 8_388_608 && bad.length === 0 && dupes === 0 && !allSame;
  row('board_file', ok, `${board.length} rows, ${boardBytes} bytes${bad.length ? `; first problems: ${bad.join('; ')}` : ''}${dupes ? `; ${dupes} duplicate slugs` : ''}${allSame ? '; all implied values identical' : ''}`);
}

// ---- 3. sorted_by_value ----
if (board) {
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  const ranksOk = ranks.every((v, i) => v === i + 1);
  const orderOk = board.every((r, i) => i === 0 || r.implied_value_usd <= board[i - 1].implied_value_usd);
  const allSame = board.length >= 2 && board.every((r) => r.implied_value_usd === board[0].implied_value_usd);
  row('sorted_by_value', ranksOk && orderOk && !allSame, ranksOk && orderOk ? `ranks 1..${board.length}, implied value non-increasing` : 'ranks or order broken');
}

// ---- 4. coverage ----
if (board && snapshot) {
  const have = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !have.has(s));
  row('coverage', missing.length === 0, missing.length === 0 ? `all ${snapshot.watchlist.length} watchlist slugs present` : `missing ${missing.length}: ${missing.slice(0, 5).join(', ')}`);
}

// ---- 5. farm_steps ----
if (board) {
  const bad = [];
  for (const r of board) {
    if (!Array.isArray(r.farm_steps) || r.farm_steps.length < 3 || r.farm_steps.length > 12) { bad.push(`${r.slug}: ${r.farm_steps?.length} steps`); break; }
    const short = r.farm_steps.find((s) => typeof s !== 'string' || s.trim().length < 20 || s.trim().length > 600);
    if (short !== undefined) { bad.push(`${r.slug}: a step of ${short.trim().length} chars`); break; }
  }
  row('farm_steps', bad.length === 0, bad.length === 0 ? `every row has 3-12 steps of 20-600 chars` : bad[0]);
}

// ---- 6. screenshots ----
try {
  const shotsDir = join(dir, 'screenshots');
  const names = readdirSync(shotsDir, { withFileTypes: true }).filter((e) => e.isFile() && !e.name.startsWith('.')).map((e) => e.name).sort();
  const problems = [];
  for (const n of names) {
    if (!PLAIN_NAME.test(n)) { problems.push(`${n}: bad name`); continue; }
    const buf = readFileSync(join(shotsDir, n));
    if (buf.length > 524288) problems.push(`${n}: ${buf.length} bytes over 512 KiB`);
    try {
      const { type, width, height } = imageSize(buf, n);
      const long = Math.max(width, height);
      const short = Math.min(width, height);
      if (long > 1440) problems.push(`${n}: long side ${long} over 1440`);
      if (short < 800) problems.push(`${n}: short side ${short} under 800`);
      if (buf.length >= 300000 && buf.length <= 350000) { /* in the target band */ }
    } catch (e) { problems.push(String(e.message)); }
  }
  const ok = names.length >= 3 && names.length <= 4 && problems.length === 0;
  const sizes = names.map((n) => `${n} ${(statSync(join(shotsDir, n)).size / 1024).toFixed(0)} KiB`).join(', ');
  row('screenshots', ok, `${names.length} images (${sizes})${problems.length ? `; ${problems.join('; ')}` : ''}`);
} catch (e) {
  row('screenshots', false, String(e.message));
}

// ---- 7. dossier_matches ----
try {
  const written = readFileSync(join(dir, 'dossier.json'));
  const rebuilt = buildDossier(dir, { text_max_bytes: 65536, screenshots: { max: 4, max_bytes: 524288 }, dashboard: { max_files: 400, max_bytes: 4194304 } });
  const same = Buffer.compare(written, Buffer.from(rebuilt)) === 0;
  const doc = JSON.parse(written.toString('utf8'));
  const cut = doc.text.includes('Cut at');
  row('dossier_matches', same && written.length <= 1_572_864, same ? `byte-identical rebuild, ${written.length} bytes${cut ? ' (text cut at 64 KiB — dashboard source over budget!)' : ', full source in text'}` : 'dossier.json differs from a rebuild');
} catch (e) {
  row('dossier_matches', false, String(e.message));
}

const failed = results.filter((r) => !r.ok).length;
process.stdout.write(failed === 0 ? 'check-gate: all 7 gate rows pass\n' : `check-gate: ${failed} gate row(s) fail\n`);
process.exit(failed === 0 ? 0 : 1);
