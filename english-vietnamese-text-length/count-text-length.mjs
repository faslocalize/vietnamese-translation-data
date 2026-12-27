#!/usr/bin/env node
// How much longer Vietnamese is than English, in characters, words and bytes, counted on both sides of public parallel
// corpora (OPUS, moses format: line n of <corpus>.en-vi.en and line n of <corpus>.en-vi.vi are one pair).
//   node count-text-length.mjs <dir with one folder per corpus> > text-length.json
// Corpora of interface texts are counted apart from corpora of sentences. No dependency, no network. Only counts leave
// this script: no line of a corpus is written out.
import { createHash } from "node:crypto";
import { createReadStream, readdirSync, statSync } from "node:fs";
import { createInterface } from "node:readline";
import { join } from "node:path";

const root = process.argv[2];
if (!root) { console.error("usage: count-text-length.mjs <corpora dir>"); process.exit(2); }

/** Corpora whose lines are labels, menu items and messages of programs. */
const SOFTWARE = new Set(["GNOME", "KDE4", "translatewiki"]);
/** Two lines of three are the same in both languages: references and names nobody translated. */
const LEFT_OUT = new Set(["Wikipedia"]);
/** English length in characters, from and to. */
const BINS = [[1, 10], [11, 20], [21, 30], [31, 50], [51, 70], [71, 100], [101, Infinity]];
/** Lengths of a label for which the room is given one by one. */
const LABELS = Array.from({ length: 58 }, (_, i) => i + 3);
/** Room for a label as "so many characters more than the English", tried on every label of up to 30 characters. */
const EXTRA = [0, 5, 8, 10, 12, 15, 20];
/** The room a common guideline asks for, by English length: from, to, least and most room as a share of the English.
    IBM's averages for European languages, in W3C's "Text size in translation". */
const GUIDELINE = [[1, 10, 2, 3], [11, 20, 1.8, 2], [21, 30, 1.6, 1.8], [31, 50, 1.4, 1.6], [51, 70, 1.51, 1.7], [71, Infinity, 1.3, 1.3]];

const chars = (s) => [...s].length;
const words = (s) => s.split(" ").length;
const clean = (s) => s.normalize("NFC").replace(/&(?=\p{L})/gu, "").replace(/\s+/g, " ").trim();
const letter = /\p{L}/u;

const at = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)];
const round = (x, d = 2) => Math.round(x * 10 ** d) / 10 ** d;

const blank = () => ({ pairs: 0, sameInBoth: 0, notAligned: 0, en: { chars: 0, words: 0, bytes: 0 }, vi: { chars: 0, words: 0, bytes: 0 }, rows: [] });

function tally(c, en, vi, sentences) {
  if (en.toLowerCase() === vi.toLowerCase()) { c.sameInBoth++; return; }
  const a = chars(en), b = chars(vi);
  // a sentence three times as long, or a third as long, is a pair that does not belong together
  if (sentences && (b > 3 * a || a > 3 * b)) { c.notAligned++; return; }
  c.pairs++;
  c.en.chars += a; c.vi.chars += b;
  c.en.words += words(en); c.vi.words += words(vi);
  c.en.bytes += Buffer.byteLength(en); c.vi.bytes += Buffer.byteLength(vi);
  c.rows.push([a, b]);
}

function report(c) {
  const { rows, ...sums } = c;
  const ratios = rows.map(([a, b]) => b / a).sort((x, y) => x - y);
  const part = (list) => {
    const r = list.map(([a, b]) => b / a).sort((x, y) => x - y);
    return r.length ? { pairs: r.length, median: round(at(r, 0.5)), p75: round(at(r, 0.75)), p90: round(at(r, 0.9)), longer: list.filter(([a, b]) => b > a).length, over150: list.filter(([a, b]) => b > 1.5 * a).length, over200: list.filter(([a, b]) => b > 2 * a).length } : { pairs: 0 };
  };
  return {
    ...sums,
    ratio: { chars: round(c.vi.chars / c.en.chars, 3), words: round(c.vi.words / c.en.words, 3), bytes: round(c.vi.bytes / c.en.bytes, 3), median: round(at(ratios, 0.5)), p90: round(at(ratios, 0.9)) },
    byLength: BINS.map(([from, to]) => ({ from, to: to === Infinity ? null : to, ...part(rows.filter(([a]) => a >= from && a <= to)) })),
    labels: LABELS.map((n) => {
      const v = rows.filter(([a]) => a === n).map(([, b]) => b).sort((x, y) => x - y);
      return v.length ? { english: n, pairs: v.length, median: at(v, 0.5), p90: at(v, 0.9), p95: at(v, 0.95) } : { english: n, pairs: 0 };
    }),
    extra: (() => {
      const short = rows.filter(([a]) => a <= 30);
      return { upTo: 30, pairs: short.length, fits: Object.fromEntries(EXTRA.map((k) => [k, short.filter(([a, b]) => b <= a + k).length])) };
    })(),
    guideline: GUIDELINE.map(([from, to, least, most]) => {
      const part = rows.filter(([a]) => a >= from && a <= to);
      return { from, to: to === Infinity ? null : to, least, most, pairs: part.length, fitLeast: part.filter(([a, b]) => b <= least * a).length, fitMost: part.filter(([a, b]) => b <= most * a).length };
    }),
  };
}

async function* lines(file) {
  for await (const raw of createInterface({ input: createReadStream(file, "utf8"), crlfDelay: Infinity })) yield raw;
}

const everywhere = { software: new Set(), sentences: new Set() }; // a pair that two corpora share counts once in the total
const total = { software: blank(), sentences: blank() };
const corpora = {};
for (const name of readdirSync(root).sort()) {
  const dir = join(root, name);
  if (LEFT_OUT.has(name) || !statSync(dir).isDirectory()) continue;
  const files = readdirSync(dir);
  const [enFile, viFile] = [".en", ".vi"].map((x) => files.find((f) => f.endsWith(x)));
  if (!enFile || !viFile) continue;
  const kind = SOFTWARE.has(name) ? "software" : "sentences";
  const c = blank();
  const seen = new Set();
  const other = lines(join(dir, viFile));
  let read = 0;
  for await (const rawEn of lines(join(dir, enFile))) {
    const rawVi = (await other.next()).value ?? "";
    read++;
    const en = clean(rawEn), vi = clean(rawVi);
    if (!letter.test(en) || !letter.test(vi)) continue;
    const key = createHash("sha1").update(`${en}\n${vi}`).digest("base64");
    if (seen.has(key)) continue;
    seen.add(key);
    tally(c, en, vi, kind === "sentences");
    if (!everywhere[kind].has(key)) { everywhere[kind].add(key); tally(total[kind], en, vi, kind === "sentences"); }
  }
  corpora[name] = { kind, lines: read, ...report(c) };
}

// The same news sentences in several languages: the Asian Language Treebank keeps one file per language, line by line
// the same text. Its English and Vietnamese sides are the folder ALT, the others ALT-<language>.
const sameText = {};
for (const name of readdirSync(root).filter((x) => /^ALT(-\w+)?$/.test(x)).sort()) {
  const dir = join(root, name);
  for (const file of readdirSync(dir).filter((x) => /^ALT\.\w+-vi\.\w+$/.test(x))) {
    const lang = file.split(".").at(-1);
    if (sameText[lang] || (lang === "vi" && name !== "ALT")) continue;
    const c = { lines: 0, chars: 0, bytes: 0 };
    for await (const raw of lines(join(dir, file))) { const s = clean(raw); c.lines++; c.chars += chars(s); c.bytes += Buffer.byteLength(s); }
    sameText[lang] = c;
  }
}
console.log(JSON.stringify({ measured: new Date().toISOString().slice(0, 10), unit: "distinct pairs of an English and a Vietnamese line; lengths in Unicode characters after NFC, words by spaces, bytes in UTF-8", sameText, corpora, total: { software: report(total.software), sentences: report(total.sentences) } }, null, 1));
