#!/usr/bin/env node
// How published Vietnamese writes the day and the month of a date: "ngày 5 tháng 1" or "ngày 05 tháng 01".
// Counts on the Vietnamese side of public parallel corpora (OPUS, moses format: one sentence per line).
//   node count-vi-dates.mjs <dir with one folder per corpus> > vietnamese-dates.json
// A folder holds the files of one corpus; the file whose name ends in ".vi" is read. Lines are counted once per corpus.
// No dependency, no network. Only counts leave this script: no sentence of a corpus is written out.
import { createHash } from "node:crypto";
import { createReadStream, readdirSync, statSync } from "node:fs";
import { createInterface } from "node:readline";
import { join } from "node:path";

const root = process.argv[2];
if (!root) { console.error("usage: count-vi-dates.mjs <corpora dir>"); process.exit(2); }

// "ngày 5 tháng 1", "ngày 05 tháng 01 năm 2026"; not "5 tháng 1 tuần" (a length of time: no "ngày" before it)
const WRITTEN = /(?<![\p{L}\p{N}])ngày\s+(\d{1,2})\s+tháng\s+(\d{1,2})(?![\d,.]*\d)(?:\s+năm\s+(\d{4}))?/giu;
// 5/1/2026, 05/01/2026 (day first, as Vietnamese writes it); a date with a first number over 12 cannot be month first
const NUMERIC = /(?<![\d/.-])(\d{1,2})\/(\d{1,2})\/(\d{4})(?![\d/])/g;

const blank = () => ({
  lines: 0,
  written: { dates: 0, withYear: 0, dayUnder10: { zero: 0, noZero: 0 }, monthUnder10: { zero: 0, noZero: 0 }, month1or2: { zero: 0, noZero: 0 }, month3to9: { zero: 0, noZero: 0 }, canTakeZero: { some: 0, none: 0 } },
  numeric: { dates: 0, dayUnder10: { zero: 0, noZero: 0 }, monthUnder10: { zero: 0, noZero: 0 }, dayOver12: 0 },
});
const add = (slot, text) => slot[text.length === 2 ? "zero" : "noZero"]++;

const everywhere = new Set(); // a line that several corpora share counts once in the total
const total = blank();

function tally(c, line) {
  c.lines++;
  for (const m of line.matchAll(WRITTEN)) {
    const d = Number(m[1]), mo = Number(m[2]);
    if (d < 1 || d > 31 || mo < 1 || mo > 12) continue;
    c.written.dates++;
    if (m[3]) c.written.withYear++;
    if (d < 10) add(c.written.dayUnder10, m[1]);
    if (mo < 10) { add(c.written.monthUnder10, m[2]); add(mo <= 2 ? c.written.month1or2 : c.written.month3to9, m[2]); }
    if (d < 10 || mo < 10) c.written.canTakeZero[(d < 10 && m[1].length === 2) || (mo < 10 && m[2].length === 2) ? "some" : "none"]++;
  }
  for (const m of line.matchAll(NUMERIC)) {
    const d = Number(m[1]), mo = Number(m[2]);
    if (d < 1 || d > 31 || mo < 1 || mo > 12) continue;
    c.numeric.dates++;
    if (d > 12) c.numeric.dayOver12++;
    if (d < 10) add(c.numeric.dayUnder10, m[1]);
    if (mo < 10) add(c.numeric.monthUnder10, m[2]);
  }
}

async function count(file) {
  const c = blank();
  const seen = new Set();
  for await (const raw of createInterface({ input: createReadStream(file, "utf8"), crlfDelay: Infinity })) {
    const line = raw.normalize("NFC").trim();
    if (!line) continue;
    const key = createHash("sha1").update(line).digest("base64");
    if (seen.has(key)) continue;
    seen.add(key);
    tally(c, line);
    if (!everywhere.has(key)) { everywhere.add(key); tally(total, line); }
  }
  return c;
}

const corpora = {};
for (const name of readdirSync(root).sort()) {
  const dir = join(root, name);
  if (!statSync(dir).isDirectory()) continue;
  const file = readdirSync(dir).find((f) => f.endsWith(".vi"));
  if (file) corpora[name] = await count(join(dir, file));
}
console.log(JSON.stringify({ measured: new Date().toISOString().slice(0, 10), unit: "distinct Vietnamese lines: once per corpus in `corpora`, once over all corpora in `total`", corpora, total }, null, 1));
