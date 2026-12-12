#!/usr/bin/env node
// One-off: copy the payments and receipts recorded by the old PHP site into the portal database.
// Usage:  node --no-warnings server/import-php-payments.js /path/to/old/payments.sqlite [/data/pops.sqlite]
// Safe to run more than once: rows already present (same payment reference) are skipped, and receipt numbers are kept as they were.
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const [oldFile, newFile = process.env.POPS_DB || '/data/pops.sqlite'] = process.argv.slice(2);
if (!oldFile) { console.error('Usage: node --no-warnings server/import-php-payments.js <old payments.sqlite> [portal pops.sqlite]'); process.exit(1); }
const db = new DatabaseSync(path.resolve(newFile));
// make sure the tables and extra columns exist exactly as the running portal expects
require('./payments.js').create({ db: Object.assign(db, { getSetting: () => null }), env: process.env, audit: () => {} });
db.exec('ATTACH DATABASE ' + JSON.stringify(path.resolve(oldFile)).replace(/"/g, "'") + ' AS old');
const cols = (t) => db.prepare(`PRAGMA ${t === 'old' ? 'old.' : 'main.'}table_info(payments)`).all().map((c) => c.name);
const common = cols('old').filter((c) => cols('main').includes(c));
const before = db.prepare('SELECT COUNT(*) c FROM main.payments').get().c;
db.exec(`INSERT OR IGNORE INTO main.payments(${common.join(',')}) SELECT ${common.join(',')} FROM old.payments`);
try { db.exec('INSERT OR IGNORE INTO main.webhook_events SELECT * FROM old.webhook_events'); } catch (e) { /* table may be absent */ }
const after = db.prepare('SELECT COUNT(*) c FROM main.payments').get().c;
console.log(`Imported ${after - before} payment(s). The portal now holds ${after}.`);
