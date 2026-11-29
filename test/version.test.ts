// The versions GET /version gives: this connector's, as package.json has it,
// and the medrec contract it follows, which is the release whose answers it is
// held to (test/golden/medrec.json). And the reader its own views script names,
// no newer than the one medrec of that contract names in its own views: it
// writes none of medrec 0.9.18's medicines.json, which made medrec name 0.9.18.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MEDREC_CONTRACT, VERSION, VIEWS_READER } from '../src/version';

const read = (path: string) => JSON.parse(readFileSync(join(import.meta.dirname, '..', path), 'utf8'));

describe('the versions', () => {
  it("are package.json's version", () => {
    expect(VERSION).toBe(read('package.json').version);
  });

  it("follow the contract of the medrec whose answers the connector is held to", () => {
    expect(MEDREC_CONTRACT).toBe(read('test/golden/medrec.json').medrec_version);
  });

  it("name for the connector's own views a reader no newer than medrec of that contract names for its own", () => {
    const medrecs = read('test/fixtures/words/views/views.json');
    expect(medrecs.medrec).toBe(MEDREC_CONTRACT);
    const parts = (v: string) => v.split('.').map(Number);
    const [ours, theirs] = [parts(VIEWS_READER), parts(medrecs.reader)];
    const newer = ours.findIndex((n, i) => n !== theirs[i]);
    expect(newer === -1 || ours[newer]! < theirs[newer]!).toBe(true);
    expect(VIEWS_READER).toBe('0.9.15');
  });
});
