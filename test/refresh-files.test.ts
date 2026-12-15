// medrec 0.10.0 to 0.11.1 changed only what its refresher writes beside the
// records (data contract: status.json, attempts/, _requests/done/): a `gap`
// and `partial` outcomes, `skipped` in counts, and `needs_person` with the
// reason `keychain` for a provider's `key_not_read`. The connector reads none
// of those files, so a folder that holds them as 0.11.1 writes them answers
// exactly as one that holds those of 0.9.7.

import { appendFileSync, cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { callTool } from '../src/records/tools';
import { DEMO, RawWithDerived, folderAt } from './support';

const TODAY = '2026-11-23';
const scratch = mkdtempSync(join(tmpdir(), 'oyh-refresh-files-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const CALLS: [string, Record<string, unknown>][] = [
  ['medrec_summary', {}],
  ['medrec_summary', { person: 'Robin Example' }],
  ['medrec_search', { query: 'cholesterol' }],
  ['medrec_records', { kind: 'tests', person: 'Robin Example' }],
  ['medrec_records', { kind: 'conditions', person: 'Alex Example' }],
];

async function answers(root: string): Promise<unknown[]> {
  const out = [];
  for (const [name, args] of CALLS) {
    out.push(await callTool(name, args, { store: new RawWithDerived(folderAt(root), 'records', root), today: TODAY }));
  }
  return out;
}

/** The demo folder's refresher files, rewritten as medrec 0.11.1 writes them. */
function as0111(root: string): void {
  const statusPath = join(root, '_status/status.json');
  const status = JSON.parse(readFileSync(statusPath, 'utf8'));
  status.refresher.medrec_version = '0.11.1';
  const [first, second] = status.sources;
  first.last_attempt = {
    ...first.last_attempt,
    outcome: 'partial',
    exit_code: 0,
    error: null,
    counts: { records_added: 1, records_unchanged: 40, skipped: 2 },
  };
  first.failures = 0;
  first.gap = {
    since: '2026-11-22T17:00:00Z',
    attempts: 1,
    skipped: 2,
    what: ['Observation?category=laboratory'],
    skips_sha256: 'a'.repeat(64),
    short_waits: 1,
  };
  second.sign_in = {
    ...second.sign_in,
    state: 'unknown',
    needs_person: { reason: 'keychain', since: '2026-11-22T18:00:00Z', command: `${second.cli} profiles leftovers` },
  };
  writeFileSync(statusPath, JSON.stringify(status, null, 2));
  const attempts = join(root, '_status/attempts', readdirSync(join(root, '_status/attempts'))[0]!);
  appendFileSync(
    attempts,
    JSON.stringify({
      schema: 'medrec-attempt/v1',
      attempt: 't_aaaaaaaaaaaaaaaaaaaa',
      source: first.source,
      person: first.person,
      cli: first.cli,
      organization: first.organization,
      started_at: '2026-11-22T17:00:00Z',
      finished_at: '2026-11-22T17:01:00Z',
      trigger: 'request',
      requests: ['x_aaaaaaaaaaaaaaaaaaaa'],
      outcome: 'partial',
      exit_code: 0,
      error: null,
      import: 'i_aaaaaaaaaaaaaaaaaaaa',
      counts: { records_added: 1, records_unchanged: 40, skipped: 2 },
    }) + '\n',
  );
  const done = join(root, '_requests/done');
  const [request] = readdirSync(done);
  const r = JSON.parse(readFileSync(join(done, request!), 'utf8'));
  r.handled = { ...r.handled, outcome: 'partial', sources: [{ source: first.source, outcome: 'partial', attempt: 't_aaaaaaaaaaaaaaaaaaaa', next_allowed_at: null }] };
  writeFileSync(join(done, request!), JSON.stringify(r, null, 2));
}

describe("a folder medrec 0.11.1's refresher wrote", () => {
  it('answers as one of 0.9.7', async () => {
    const before = join(scratch, 'before');
    const after = join(scratch, 'after');
    cpSync(DEMO, before, { recursive: true });
    cpSync(DEMO, after, { recursive: true });
    as0111(after);
    expect(readFileSync(join(after, '_status/status.json'), 'utf8')).toContain('"gap"');
    const [a, b] = [await answers(before), await answers(after)];
    expect(a.every((x) => x !== null)).toBe(true);
    for (const x of a) expect((x as { isError?: boolean }).isError, JSON.stringify(x).slice(0, 300)).not.toBe(true);
    expect(b).toEqual(a);
  });
});
