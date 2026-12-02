// Kept equal to package.json's version by test/version.test.ts.
export const VERSION = '0.1.0';

/**
 * The medrec release whose data contract this connector follows: it reads
 * views whose `reader` (views.json) is this one or older, and GET /version
 * says it.
 */
export const MEDREC_CONTRACT = '0.9.20';

/**
 * The oldest medrec contract a reader must follow to read the views this
 * connector's own script writes (their `reader`). It is the one medrec names
 * for what this script writes too, and no newer than medrec names for its own:
 * medrec 0.9.18 names 0.9.18 for medicines.json, 0.9.19 names 0.9.19 for
 * the history and 0.9.20 names 0.9.20 for the card charges, none of which this
 * script writes, so a connector of an older contract still reads its views.
 */
export const VIEWS_READER = '0.9.15';
