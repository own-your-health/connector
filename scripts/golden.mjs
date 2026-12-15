#!/usr/bin/env node
// Records what `medrec mcp` answers to test/golden/calls.json, over the demo
// folder, the large synthetic one (scripts/synth.mjs) and medrec's own, for
// provider labels (scripts/labels-folder.mjs), and for what sources say, what is
// entered in error, what a source gave and what a questionnaire asks, of a grown
// person and in a child's chart, and for the follow-ups and drugs of papers, a
// vaccine schedule and an invoice's only amount (scripts/own-folder.mjs), into
// test/golden/medrec.json, a call a line. test/golden.test.ts then holds this
// connector's answers to the same calls equal to medrec's.
//
//   node scripts/golden.mjs        (needs a debug build of medrec on PATH:
//                                   `cargo build` in medrec's checkout, then
//                                   PATH=<checkout>/target/debug:$PATH)
//
// medrec runs in a scratch HOME with its own config, over copies of the
// folders: it never sees a real profile, folder or credential. Its keychain is
// medrec's test stand-in (MEDREC_TEST_KEYCHAIN_LOG), which holds no key and
// never reaches the real Keychain. medrec reads that variable in a debug build
// only, so a medrec that is not one is refused before it runs. The folders in TABLED have a HOME of their
// own, which keeps the invented vaccine schedule of medrec's tests
// (scripts/cdsi.mjs).

import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { parseExact } from '../src/records/numbers.ts';
import { keepCdsi } from './cdsi.mjs';
import { debugMedrec, standIn } from './medrec-bin.mjs';
import { labelsFolder } from './labels-folder.mjs';
import { OWN, TABLED, ownFolder } from './own-folder.mjs';
import { synth } from './synth.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

const MEDREC = debugMedrec();
const scratch = mkdtempSync(join(tmpdir(), 'oyh-golden-'));
/** A machine's environment, its HOME under the scratch directory. */
const machine = (home) => ({
  PATH: process.env.PATH,
  HOME: home,
  XDG_CONFIG_HOME: join(home, 'config'),
  XDG_CACHE_HOME: join(home, 'cache'),
  XDG_DATA_HOME: join(home, 'data'),
  MEDREC_KEYCHAIN_SERVICE: 'own-your-health-connector-golden-none',
  ...standIn(home),
  NO_COLOR: '1',
  TZ: 'UTC',
});
const plain = machine(scratch);
const tabled = machine(join(scratch, 'tabled'));
mkdirSync(tabled.HOME);
const envOf = (name) => (TABLED.includes(name) ? tabled : plain);
const run = (env, ...args) => execFileSync(MEDREC, args, { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const medrec = (...args) => run(plain, ...args);
keepCdsi((...args) => run(tabled, ...args), join(scratch, 'cdsi.zip'));

const folders = { demo: join(scratch, 'demo'), large: join(scratch, 'large'), labels: join(scratch, 'labels') };
cpSync(join(ROOT, 'test/fixtures/records'), folders.demo, { recursive: true });
synth(folders.large);
labelsFolder(folders.labels);
for (const name of OWN) folders[name] = ownFolder(name, join(scratch, name));
for (const [name, path] of Object.entries(folders)) {
  const medrec = (...args) => run(envOf(name), ...args);
  medrec('profiles', 'add', name);
  medrec('--profile', name, 'config', 'set', 'folder', path);
  // medrec reads a code's plain name from the folder's views. The recorded
  // views stand in for a machine with the published table.
  medrec('--profile', name, 'views', 'write', '--json');
  if (name === 'demo' || name === 'large') codeNames(path, join(ROOT, 'test/fixtures/code-names', name === 'demo' ? 'records' : name));
}

/** Puts the recorded code-names.json files in a folder's views. */
function codeNames(folder, from) {
  const at = join(folder, 'views/views.json');
  const index = JSON.parse(readFileSync(at, 'utf8'));
  for (const file of readdirSync(from)) {
    const pid = file.replace(/\.json$/, '');
    const bytes = readFileSync(join(from, file));
    const md5 = createHash('md5').update(bytes).digest('hex');
    writeFileSync(join(folder, 'views', pid, `code-names.${md5.slice(0, 12)}.json`), bytes);
    index.people[pid].files['code-names.json'] = md5;
  }
  writeFileSync(at, JSON.stringify(index));
}

const version = medrec('-V').trim().split(' ').pop();
const today = new Date().toISOString().slice(0, 10);

/** One `medrec mcp` per folder and viewer (`--viewer`), spoken to over stdio, one request at a time. */
function server(profile, viewer) {
  const child = spawn(MEDREC, ['--profile', profile, 'mcp', ...(viewer === undefined ? [] : ['--viewer', viewer])], { env: envOf(profile), stdio: ['pipe', 'pipe', 'inherit'] });
  const lines = createInterface({ input: child.stdout });
  const waiting = [];
  // Numbers as medrec prints them: JSON.parse would write its 4.0 as 4.
  lines.on('line', (l) => waiting.shift()?.(parseExact(l)));
  let next = 1;
  const request = (method, params) =>
    new Promise((resolve) => {
      waiting.push(resolve);
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: next++, method, ...(params === undefined ? {} : { params }) })}\n`);
    });
  return { child, request, notify: (method) => child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method })}\n`) };
}

const servers = {};
const init = {};
const start = async (name, viewer) => {
  const s = server(name, viewer);
  const answer = await s.request('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'golden', version: '1' } });
  s.notify('notifications/initialized');
  return { s, answer };
};
for (const name of Object.keys(folders)) {
  const { s, answer } = await start(name);
  init[name] = answer;
  servers[name] = s;
}
const tools = await servers.demo.request('tools/list', {});

const { calls } = JSON.parse(readFileSync(join(ROOT, 'test/golden/calls.json'), 'utf8'));
// A call with a viewer is answered as that person.
for (const c of calls) {
  const key = `${c.folder}/${c.viewer}`;
  if (c.viewer !== undefined && !servers[key]) servers[key] = (await start(c.folder, c.viewer)).s;
}
const byLabel = {};
const results = [];
for (const c of calls) {
  const plain = c.arguments !== null && typeof c.arguments === 'object' && !Array.isArray(c.arguments);
  const args = plain ? { ...c.arguments } : c.arguments;
  if (c.cursor_from) args.cursor = byLabel[c.cursor_from].result.structuredContent.next_cursor;
  if (c.id_from) args.id = byLabel[c.id_from.label].result.structuredContent.items[c.id_from.item].id;
  const answer = await servers[c.viewer === undefined ? c.folder : `${c.folder}/${c.viewer}`].request('tools/call', { name: c.name, ...(args === undefined ? {} : { arguments: args }) });
  delete answer.id;
  if (c.label) byLabel[c.label] = answer;
  results.push({ folder: c.folder, ...(c.viewer === undefined ? {} : { viewer: c.viewer }), name: c.name, ...(args === undefined ? {} : { arguments: args }), answer });
}
for (const s of Object.values(servers)) s.child.stdin.end();

const out = join(ROOT, 'test/golden/medrec.json');
/** A list with each of its items on a line. */
const lines = (list) => `[\n${list.map((x) => JSON.stringify(x)).join(',\n')}\n]`;
// medrec answers as of the day it runs (UTC): a run that crossed midnight has two.
if (new Date().toISOString().slice(0, 10) !== today) {
  rmSync(scratch, { recursive: true, force: true });
  throw new Error(`the run began on ${today} and ended on another day (UTC), so its answers name two days: run it again.`);
}
const head = {
  about: 'What `medrec mcp` answered, written by scripts/golden.mjs. Every record in these folders is invented.',
  medrec_version: version,
  as_of: today,
  instructions: init.demo.result.instructions,
};
// An error that names a file names it on this machine: the scratch folder is written as `<scratch>`.
const local = [realpathSync(scratch), scratch];
writeFileSync(
  out,
  local.reduce((text, at) => text.replaceAll(at, '<scratch>'), `{\n${Object.entries(head).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)},\n`).join('')}"tools": ${lines(tools.result.tools)},\n"results": ${lines(results)}\n}\n`),
);
rmSync(scratch, { recursive: true, force: true });
console.log(`${results.length} calls to medrec ${version} (as of ${today}) written to ${out}`);
