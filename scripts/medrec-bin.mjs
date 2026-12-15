// The medrec that scripts/golden.mjs and scripts/derived.mjs run: the one on
// PATH, which must be a debug build (target/debug/medrec), with medrec's
// keychain stand-in. MEDREC_TEST_KEYCHAIN_LOG makes medrec's keychain one that
// holds no key and writes a line to that file for each read; it never reaches
// the real Keychain. medrec reads the variable in a debug build only, so a
// release build, which would read the real Keychain, is refused before it runs.
//
// Build one with `cargo build` in medrec's checkout, then run the script with
// PATH=<checkout>/target/debug:$PATH.

import { existsSync, realpathSync } from 'node:fs';
import { join } from 'node:path';

/** The debug medrec on PATH, or an error that says how to get one. */
export function debugMedrec() {
  const found = (process.env.PATH ?? '')
    .split(':')
    .filter(Boolean)
    .map((dir) => join(dir, 'medrec'))
    .find((p) => existsSync(p));
  if (!found) throw new Error('no medrec on PATH: build medrec with `cargo build` and put its target/debug first on PATH.');
  const real = realpathSync(found);
  if (!/\/target\/debug\/medrec$/.test(real)) {
    throw new Error(
      `${real} is not a debug build of medrec (target/debug/medrec). A release build ignores MEDREC_TEST_KEYCHAIN_LOG and would read the real Keychain, so it is not run.`,
    );
  }
  return real;
}

/** The keychain stand-in's variable, its log in `home`. */
export const standIn = (home) => ({ MEDREC_TEST_KEYCHAIN_LOG: join(home, 'keychain.log') });
